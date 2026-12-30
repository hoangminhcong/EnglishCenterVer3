package englishcenter.modules.vocabulary.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.vocabulary.dto.VocabularyDtos.*;
import englishcenter.modules.vocabulary.repository.VocabularyRepository;
import englishcenter.modules.vocabulary.service.VocabularyEnrichmentService.WordDraft;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

// [Phụ trách: Anh Đoàn] Phase 13 · Nghiệp vụ Vườn Từ (vườn, chậu, từ vựng, vòng học, Speed Review, lịch ôn, streak & helper AI: API #36–49).
@Service
public class VocabularyService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_WORDS_PER_POT = 500;
    private static final int BATCH_SIZE = 5;
    private static final Set<String> VALID_COURSE_IMAGES = Set.of("flower-bed", "flower-shelf", "seedling");
    private static final List<String> PLANT_DESIGNS = List.of(
            "tulip-amber", "tulip-coral", "bluebell", "lavender", "cactus");

    private final VocabularyRepository repo;
    private final VocabularyEnrichmentService enrichment;
    private final TransactionTemplate tx;
    private final Clock clock;

    public VocabularyService(
            VocabularyRepository repo,
            VocabularyEnrichmentService enrichment,
            TransactionTemplate tx,
            Clock clock) {
        this.repo = repo;
        this.enrichment = enrichment;
        this.tx = tx;
        this.clock = clock;
    }

    // [#36 | Anh Đoàn] Lấy toàn bộ thư viện Vườn Từ của học viên (vườn, chậu, tiến độ nở hoa, lịch ôn và streak).
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public VocabularyLibraryDto getLibrary(AuthUserSession user) {
        UUID studentId = requireEnrolledStudent(user);
        var courses = repo.listCourses(studentId);
        var allPots = repo.listAllPotSummaries(studentId);
        Map<UUID, List<VocabPotSummaryDto>> potsByCourse = new LinkedHashMap<>();
        for (var pot : allPots) {
            potsByCourse.computeIfAbsent(pot.courseId(), ignored -> new ArrayList<>())
                    .add(new VocabPotSummaryDto(pot.id(), pot.title(), pot.plantDesign(),
                            pot.total(), pot.bloomed(), pot.learnedSteps(),
                            pot.best(), pot.reviewWins(), pot.nextWitherAt()));
        }
        var courseDtos = courses.stream()
                .map(c -> new VocabCourseSummaryDto(c.id(), c.title(), c.coverImage(),
                        potsByCourse.getOrDefault(c.id(), List.of())))
                .toList();
        var activity = repo.findActivity(studentId).orElse(null);
        return new VocabularyLibraryDto(courseDtos, activity);
    }

    // [#37 | Anh Đoàn] Tạo vườn từ vựng mới cho học viên đã ghi danh.
    @Transactional
    public VocabCourseSummaryDto createCourse(AuthUserSession user, CreateCourseRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        String title = normalizeTitle(request.title());
        String image = resolveCourseImage(request.image(), title);
        var created = repo.insertCourse(studentId, title, image);
        return new VocabCourseSummaryDto(created.id(), created.title(), created.coverImage(), List.of());
    }

    // [#38 | Anh Đoàn] Đổi tên vườn từ vựng thuộc quyền sở hữu của học viên.
    @Transactional
    public VocabCourseSummaryDto renameCourse(AuthUserSession user, UUID courseId, RenameRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        String title = normalizeTitle(request.title());
        if (repo.renameCourse(courseId, studentId, title) != 1) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy vườn cây này.");
        }
        var course = repo.findCourse(courseId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy vườn cây này."));
        return new VocabCourseSummaryDto(course.id(), course.title(), course.coverImage(),
                repo.listPotSummariesByCourse(courseId, studentId));
    }

    // [#39 | Anh Đoàn] Xóa vườn từ vựng cùng toàn bộ chậu từ bên trong.
    @Transactional
    public void deleteCourse(AuthUserSession user, UUID courseId) {
        UUID studentId = requireEnrolledStudent(user);
        if (repo.deleteCourse(courseId, studentId) != 1) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy vườn cây này.");
        }
    }

    // [#40 | Anh Đoàn] Tạo chậu từ mới (tối đa 500 từ, tự điền IPA/POS qua AI ngoài transaction và chia batch 5 từ).
    public VocabPotSummaryDto createPot(AuthUserSession user, UUID courseId, CreatePotRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        String title = normalizeTitle(request.title());
        if (repo.findCourse(courseId, studentId).isEmpty()) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy vườn cây này.");
        }
        var limits = repo.wordColumnLimits();
        List<WordDraft> normalized = normalizeAndDeduplicate(request.entries(), Set.of(), limits);
        if (normalized.isEmpty()) {
            throw new ApiException(BAD_REQUEST, "Chậu từ cần ít nhất 1 từ vựng hợp lệ.");
        }
        if (normalized.size() > MAX_WORDS_PER_POT) {
            throw new ApiException(BAD_REQUEST, "Mỗi chậu chứa tối đa 500 từ.");
        }
        // Enrich missing IPA/POS via Cerebras outside DB transaction so no row lock is held over HTTP.
        List<WordDraft> enriched = enrichment.enrichMissing(normalized, limits.maxIpa(), limits.maxPos());

        return tx.execute(status -> {
            if (repo.lockCourse(courseId, studentId).isEmpty()) {
                throw new ApiException(NOT_FOUND, "Không tìm thấy vườn cây này.");
            }
            String previousDesign = repo.findLastPlantDesign(courseId, studentId).orElse(null);
            String plantDesign = pickPlantDesign(previousDesign);
            UUID potId = repo.insertPot(courseId, studentId, title, plantDesign);
            for (int i = 0; i < enriched.size(); i++) {
                WordDraft word = enriched.get(i);
                repo.insertWordIfAbsent(potId, studentId, word.en(), word.vi(), word.pos(),
                        word.ipa(), word.synonyms(), word.clue(), i / BATCH_SIZE, i);
            }
            return repo.findPotSummary(potId, studentId).orElseThrow();
        });
    }

    // [#41 | Anh Đoàn] Đổi tên chậu từ vựng thuộc sở hữu của học viên.
    @Transactional
    public VocabPotSummaryDto renamePot(AuthUserSession user, UUID potId, RenameRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        String title = normalizeTitle(request.title());
        if (repo.renamePot(potId, studentId, title) != 1) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này.");
        }
        return repo.findPotSummary(potId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này."));
    }

    // [#42 | Anh Đoàn] Xóa chậu từ vựng cùng toàn bộ danh sách từ bên trong.
    @Transactional
    public void deletePot(AuthUserSession user, UUID potId) {
        UUID studentId = requireEnrolledStudent(user);
        if (repo.deletePot(potId, studentId) != 1) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này.");
        }
    }

    // [#43 | Anh Đoàn] Lấy danh sách chi tiết toàn bộ từ vựng trong 1 chậu.
    @Transactional(readOnly = true)
    public List<VocabWordDto> listPotWords(AuthUserSession user, UUID potId) {
        UUID studentId = requireEnrolledStudent(user);
        if (repo.findPot(potId, studentId).isEmpty()) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này.");
        }
        return repo.listPotWords(potId, studentId);
    }

    // [#44 | Anh Đoàn] Thêm từ mới vào chậu (lọc trùng (en, vi), điền IPA/POS ngoài transaction, giới hạn 500 từ/chậu).
    public AppendWordsResponse appendPotWords(AuthUserSession user, UUID potId, AppendWordsRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        if (repo.findPot(potId, studentId).isEmpty()) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này.");
        }
        var limits = repo.wordColumnLimits();
        var preExisting = repo.listPotWordIdentities(potId, studentId);
        Set<String> preSeen = new HashSet<>(preExisting.size());
        for (var row : preExisting) {
            preSeen.add(wordIdentity(row.en(), row.vi()));
        }
        List<WordDraft> preFiltered = normalizeAndDeduplicate(request.entries(), preSeen, limits);
        if (preExisting.size() + preFiltered.size() > MAX_WORDS_PER_POT) {
            throw new ApiException(BAD_REQUEST, "Mỗi chậu chứa tối đa 500 từ.");
        }
        // Enrich only new candidate words outside DB transaction.
        List<WordDraft> enriched = preFiltered.isEmpty()
                ? List.of()
                : enrichment.enrichMissing(preFiltered, limits.maxIpa(), limits.maxPos());

        return tx.execute(status -> {
            if (repo.lockPot(potId, studentId).isEmpty()) {
                throw new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này.");
            }
            var current = repo.listPotWordIdentities(potId, studentId);
            Set<String> seen = new HashSet<>(current.size());
            int lastBatch = -1;
            int lastOrder = -1;
            for (var row : current) {
                seen.add(wordIdentity(row.en(), row.vi()));
                if (row.batchIndex() > lastBatch) {
                    lastBatch = row.batchIndex();
                }
                if (row.wordOrder() > lastOrder) {
                    lastOrder = row.wordOrder();
                }
            }
            List<WordDraft> toInsert = new ArrayList<>();
            for (WordDraft candidate : enriched) {
                if (seen.add(wordIdentity(candidate.en(), candidate.vi()))) {
                    toInsert.add(candidate);
                }
            }
            if (current.size() + toInsert.size() > MAX_WORDS_PER_POT) {
                throw new ApiException(BAD_REQUEST, "Mỗi chậu chứa tối đa 500 từ.");
            }
            int firstBatch = lastBatch + 1;
            int added = 0;
            for (WordDraft word : toInsert) {
                int batchIndex = firstBatch + (added / BATCH_SIZE);
                int wordOrder = lastOrder + 1 + added;
                added += repo.insertWordIfAbsent(potId, studentId, word.en(), word.vi(), word.pos(),
                        word.ipa(), word.synonyms(), word.clue(), batchIndex, wordOrder);
            }
            return new AppendWordsResponse(added, repo.listPotWords(potId, studentId));
        });
    }

    // [#45 | Anh Đoàn] Cập nhật danh sách từ đồng nghĩa (synonyms) cho 1 từ vựng.
    @Transactional
    public VocabWordDto updateWordSynonyms(AuthUserSession user, UUID wordId, UpdateSynonymsRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        String synonyms = request.synonyms() == null ? "" : request.synonyms().strip();
        if (synonyms.length() > 1500) {
            throw new ApiException(BAD_REQUEST, "Từ đồng nghĩa tối đa 1500 ký tự.");
        }
        return repo.updateWordSynonyms(wordId, studentId, synonyms)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy từ này."));
    }

    // [#46 | Anh Đoàn] Lưu hoàn thành vòng học (Vòng 1/2) theo nhóm từ, nâng level (0 -> 3 -> 6) và cập nhật streak.
    @Transactional
    public ProgressResponse saveStudyRound(AuthUserSession user, UUID potId, StudyRoundRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        int round = request.round();
        if (round != 1 && round != 2) {
            throw new ApiException(BAD_REQUEST, "Vòng học chỉ nhận giá trị 1 hoặc 2.");
        }
        if (repo.lockPot(potId, studentId).isEmpty()) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này.");
        }
        Set<UUID> requestedIds = new LinkedHashSet<>(request.wordIds());
        if (requestedIds.size() != request.wordIds().size()) {
            throw new ApiException(CONFLICT, "Nhóm từ đã thay đổi. Hãy mở lại chậu để tiếp tục.");
        }
        UUID firstWordId = request.wordIds().getFirst();
        Integer batchIndex = repo.findWordBatchIndex(potId, studentId, firstWordId)
                .orElseThrow(() -> new ApiException(CONFLICT, "Nhóm từ đã thay đổi. Hãy mở lại chậu để tiếp tục."));
        var batchWords = repo.listBatchWords(potId, studentId, batchIndex);
        int minRequiredLevel = (round - 1) * 3;
        boolean mismatch = batchWords.isEmpty()
                || batchWords.size() != requestedIds.size()
                || batchWords.stream().anyMatch(w -> !requestedIds.contains(w.id()) || w.level() < minRequiredLevel);
        if (mismatch) {
            throw new ApiException(CONFLICT, "Nhóm từ đã thay đổi. Hãy mở lại chậu để tiếp tục.");
        }
        repo.raiseBatchLevel(potId, studentId, batchIndex, round * 3);
        VocabActivityDto activity = recordActivityTx(studentId, request.completedAt());
        VocabPotSummaryDto pot = repo.findPotSummary(potId, studentId).orElseThrow();
        return new ProgressResponse(pot, activity);
    }

    // [#47 | Anh Đoàn] Lưu kết quả Speed Review, chống trùng chiến thắng theo attemptId, tính hạn héo 07:00 VN và cập nhật streak.
    @Transactional
    public ProgressResponse saveSpeedReview(AuthUserSession user, UUID potId, SpeedReviewRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        int score = request.score();
        int answered = request.answeredCount();
        if (score > (long) answered * 200L) {
            throw new ApiException(BAD_REQUEST, "Điểm số Speed Review không hợp lệ.");
        }
        String attemptId = request.attemptId().strip();
        if (attemptId.length() < 4 || attemptId.length() > 100) {
            throw new ApiException(BAD_REQUEST, "Mã lượt ôn tập không hợp lệ.");
        }
        var pot = repo.lockPot(potId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này."));

        OffsetDateTime effectiveCompletedAt = normalizeCompletedAt(request.completedAt());
        VocabActivityDto activity = recordActivityTx(studentId, effectiveCompletedAt);

        int newBest = Math.max(pot.bestSpeedScore(), score);
        int newReviewWins = pot.reviewWins();
        OffsetDateTime newNextWitherAt = pot.nextWitherAt();

        var counts = repo.countPotWords(potId, studentId);
        // Win rule from gardenRepository.ts: answered === totalWords && answered - score / 200 < 3
        boolean won = counts.total() > 0
                && answered == counts.total()
                && ((long) answered * 200L - score) < 600L;
        if (won) {
            boolean firstWinForAttempt = repo.insertSpeedReviewWinIfAbsent(
                    potId, studentId, attemptId, score, answered, effectiveCompletedAt);
            if (firstWinForAttempt && counts.bloomed() == counts.total()) {
                newReviewWins = pot.reviewWins() + 1;
                Instant now = clock.instant();
                if (newReviewWins == 2) {
                    newNextWitherAt = nextWatering(1);
                } else if (newNextWitherAt != null && !newNextWitherAt.toInstant().isAfter(now)) {
                    newNextWitherAt = nextWatering(7);
                }
            }
        }
        repo.updatePotSpeedProgress(potId, studentId, newBest, newReviewWins, newNextWitherAt);
        VocabPotSummaryDto summary = repo.findPotSummary(potId, studentId).orElseThrow();
        return new ProgressResponse(summary, activity);
    }

    // [#48 | Anh Đoàn] Đổi lịch ôn (nextWitherAt) cho chậu từ đã nở hoa (reviewWins >= 2 và đủ 100% từ level 6).
    @Transactional
    public VocabPotSummaryDto reschedulePot(AuthUserSession user, UUID potId, ReschedulePotRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        var pot = repo.lockPot(potId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy chậu cây này."));
        var counts = repo.countPotWords(potId, studentId);
        if (counts.total() <= 0 || pot.reviewWins() < 2 || counts.bloomed() < counts.total()) {
            throw new ApiException(BAD_REQUEST, "Chỉ chỉnh lịch khi chậu đã nở hoa.");
        }
        repo.updatePotNextWitherAt(potId, studentId, request.nextWitherAt());
        return repo.findPotSummary(potId, studentId).orElseThrow();
    }

    // [#49 | Anh Đoàn] Ghi nhận hoạt động học trong ngày theo múi giờ Việt Nam để duy trì chuỗi ngày học (streak).
    @Transactional
    public VocabActivityDto recordDailyActivity(AuthUserSession user, RecordActivityRequest request) {
        UUID studentId = requireEnrolledStudent(user);
        OffsetDateTime completedAt = request == null ? null : request.completedAt();
        return recordActivityTx(studentId, completedAt);
    }

    // [Helper nội bộ | Anh Đoàn] Tra cứu tự động phiên âm IPA và từ loại (POS) qua Cerebras AI.
    public LookupTermsResponse lookupTerms(AuthUserSession user, LookupTermsRequest request) {
        requireEnrolledStudent(user);
        return new LookupTermsResponse(enrichment.lookupTerms(request.terms()));
    }

    // [Helper nội bộ | Anh Đoàn] Tách văn bản OCR hoặc ghi chú dán tự do thành danh sách từ vựng có cấu trúc.
    public ParseTextResponse parseRawText(AuthUserSession user, ParseTextRequest request) {
        requireEnrolledStudent(user);
        var limits = repo.wordColumnLimits();
        return new ParseTextResponse(enrichment.parseRawVocabularyText(
                request.rawText(), limits.maxEn(), limits.maxVi(), limits.maxIpa()));
    }

    // [Helper nội bộ | Anh Đoàn] Quét trực tiếp ảnh trang vở từ vựng qua Vision AI thành danh sách từ có cấu trúc.
    public ParseTextResponse scanVocabularyImage(AuthUserSession user, ScanImageRequest request) {
        requireEnrolledStudent(user);
        String dataUrl = request.imageDataUrl() == null ? "" : request.imageDataUrl().strip();
        if (!dataUrl.startsWith("data:image/jpeg;base64,")
                && !dataUrl.startsWith("data:image/png;base64,")
                && !dataUrl.startsWith("data:image/webp;base64,")) {
            throw new ApiException(BAD_REQUEST, "Định dạng ảnh quét không hợp lệ.");
        }
        var limits = repo.wordColumnLimits();
        return new ParseTextResponse(enrichment.scanVocabularyImage(
                dataUrl, limits.maxEn(), limits.maxVi(), limits.maxIpa()));
    }

    private VocabActivityDto recordActivityTx(UUID studentId, OffsetDateTime completedAt) {
        Instant effective = normalizeCompletedAt(completedAt).toInstant();
        LocalDate day = effective.atZone(VN_ZONE).toLocalDate();
        var existing = repo.lockActivity(studentId);
        if (existing.isEmpty()) {
            return repo.insertActivity(studentId, day);
        }
        VocabActivityDto current = existing.get();
        if (!day.isAfter(current.day())) {
            return current;
        }
        int nextStreak = current.day().equals(day.minusDays(1)) ? current.streak() + 1 : 1;
        int nextLongest = Math.max(current.longestStreak(), nextStreak);
        return repo.updateActivity(studentId, day, nextStreak, nextLongest);
    }

    private OffsetDateTime normalizeCompletedAt(OffsetDateTime candidate) {
        Instant now = clock.instant();
        if (candidate == null) {
            return now.atOffset(ZoneOffset.UTC);
        }
        Instant instant = candidate.toInstant();
        // Prevent future-dated client clocks from freezing streak updates.
        if (instant.isAfter(now.plus(Duration.ofMinutes(5)))) {
            return now.atOffset(ZoneOffset.UTC);
        }
        return candidate;
    }

    private OffsetDateTime nextWatering(int days) {
        // 07:00 Asia/Ho_Chi_Minh is 00:00 UTC on the same calendar date.
        LocalDate todayVn = LocalDate.now(clock.withZone(VN_ZONE));
        return todayVn.plusDays(days).atStartOfDay(ZoneOffset.UTC).toOffsetDateTime();
    }

    private UUID requireEnrolledStudent(AuthUserSession user) {
        if (!"CLIENT".equals(user.portalType()) || !"STUDENT".equals(user.role())
                || !"CLIENT".equals(user.scopeType()) || user.studentId() == null) {
            throw new ApiException(FORBIDDEN, "Chỉ học viên được thực hiện thao tác này.");
        }
        UUID studentId = user.studentId();
        var statuses = repo.enrollmentStatuses(studentId);
        String activeStatus = statuses.stream()
                .filter("STUDYING"::equals)
                .findFirst()
                .orElseGet(() -> statuses.stream()
                        .filter(s -> !"TRANSFERRED".equals(s))
                        .findFirst()
                        .orElse(null));
        if (activeStatus == null || "STOPPED".equals(activeStatus)) {
            throw new ApiException(FORBIDDEN, "Chức năng Vườn Từ chỉ áp dụng cho học viên đã ghi danh khóa học.");
        }
        return studentId;
    }

    private static String normalizeTitle(String raw) {
        String title = raw == null ? "" : raw.strip();
        if (title.isEmpty() || title.length() > 120) {
            throw new ApiException(BAD_REQUEST, "Nhập tên từ 1 đến 120 ký tự.");
        }
        return title;
    }

    private static String resolveCourseImage(String requestedImage, String title) {
        if (requestedImage != null && !requestedImage.isBlank()) {
            String trimmed = requestedImage.strip();
            if (!VALID_COURSE_IMAGES.contains(trimmed)) {
                throw new ApiException(BAD_REQUEST, "Ảnh đại diện vườn cây không hợp lệ.");
            }
            return trimmed;
        }
        String lower = title.toLowerCase(Locale.ROOT);
        if (lower.contains("giao tiếp") || lower.contains("giao tiep")) {
            return "flower-shelf";
        }
        if (lower.contains("ielts")) {
            return "seedling";
        }
        return "flower-bed";
    }

    private static String pickPlantDesign(String previousDesign) {
        List<String> choices = previousDesign == null
                ? PLANT_DESIGNS
                : PLANT_DESIGNS.stream().filter(d -> !d.equals(previousDesign)).toList();
        return choices.get(ThreadLocalRandom.current().nextInt(choices.size()));
    }

    private static List<WordDraft> normalizeAndDeduplicate(
            List<VocabWordInput> entries,
            Set<String> alreadySeen,
            VocabularyRepository.WordLimits limits) {
        Set<String> seen = new HashSet<>(alreadySeen);
        List<WordDraft> result = new ArrayList<>();
        for (VocabWordInput entry : entries) {
            if (entry == null) {
                throw new ApiException(BAD_REQUEST, "Mỗi từ cần có tiếng Anh và nghĩa tiếng Việt.");
            }
            String en = entry.en() == null ? "" : entry.en().strip();
            String vi = entry.vi() == null ? "" : entry.vi().strip();
            if (en.isEmpty() || vi.isEmpty()) {
                throw new ApiException(BAD_REQUEST, "Mỗi từ cần có tiếng Anh và nghĩa tiếng Việt.");
            }
            if (en.length() > limits.maxEn()) {
                throw new ApiException(BAD_REQUEST, "Từ tiếng Anh vượt quá " + limits.maxEn() + " ký tự.");
            }
            if (vi.length() > limits.maxVi()) {
                throw new ApiException(BAD_REQUEST, "Nghĩa tiếng Việt vượt quá " + limits.maxVi() + " ký tự.");
            }
            String pos = entry.pos() == null ? "" : entry.pos().strip();
            if (pos.length() > limits.maxPos()) {
                throw new ApiException(BAD_REQUEST, "Từ loại vượt quá " + limits.maxPos() + " ký tự.");
            }
            String ipa = entry.ipa() == null ? "" : entry.ipa().strip();
            if (ipa.length() > limits.maxIpa()) {
                throw new ApiException(BAD_REQUEST, "Phiên âm IPA vượt quá " + limits.maxIpa() + " ký tự.");
            }
            String synonyms = entry.synonyms() == null ? "" : entry.synonyms().strip();
            if (synonyms.length() > 1500) {
                throw new ApiException(BAD_REQUEST, "Từ đồng nghĩa tối đa 1500 ký tự.");
            }
            String clue = entry.clue() == null ? "" : entry.clue().strip();
            if (clue.length() > 180) {
                throw new ApiException(BAD_REQUEST, "Gợi ý tối đa 180 ký tự.");
            }
            String key = wordIdentity(en, vi);
            if (!seen.add(key)) {
                continue;
            }
            result.add(new WordDraft(en, vi, pos, ipa, synonyms, clue));
        }
        return result;
    }

    private static String wordIdentity(String en, String vi) {
        return en.strip().toLowerCase(Locale.ROOT) + "\u0000" + vi.strip().toLowerCase(Locale.ROOT);
    }
}
