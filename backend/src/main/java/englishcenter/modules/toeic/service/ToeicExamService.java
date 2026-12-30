package englishcenter.modules.toeic.service;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;

import englishcenter.common.exception.ApiException;
import englishcenter.common.response.MessageResponse;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.toeic.dto.ToeicExamDtos.*;
import englishcenter.modules.toeic.repository.ToeicConversionRepository;
import englishcenter.modules.toeic.repository.ToeicExamRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Anh Đoàn] Phase 12 · Nghiệp vụ phòng thi TOEIC trực tuyến, lưu tiến độ/audio 1 lần, chấm điểm server và lịch sử thi (API #21–32).
@Service
@Transactional(readOnly = true)
public class ToeicExamService {
    private static final Map<Integer, String[]> PART_LABELS = Map.of(
            1, new String[] { "Part 1: Photographs", "Photographs" },
            2, new String[] { "Part 2: Question-Response", "Question-Response" },
            3, new String[] { "Part 3: Conversations", "Conversations" },
            4, new String[] { "Part 4: Talks", "Talks" },
            5, new String[] { "Part 5: Incomplete Sentences", "Incomplete Sentences" },
            6, new String[] { "Part 6: Text Completion", "Text Completion" },
            7, new String[] { "Part 7: Reading Comprehension", "Reading Comprehension" });

    private final ToeicExamRepository repo;
    private final ToeicConversionRepository conversions;
    private final Clock clock;

    public ToeicExamService(ToeicExamRepository repo, ToeicConversionRepository conversions, Clock clock) {
        this.repo = repo;
        this.conversions = conversions;
        this.clock = clock;
    }

    // [#21 | Anh Đoàn] Lấy danh mục các đề thi TOEIC Online đã xuất bản cho học viên.
    public List<PublicTestCatalogItem> listPublished(AuthUserSession user, String collectionGroup, String q) {
        requireStudent(user);
        return repo.listPublished(collectionGroup, q).stream().map(this::toCatalogItem).toList();
    }

    // [#22 | Anh Đoàn] Xem chi tiết cấu trúc đề thi TOEIC theo slug (tuyệt đối không trả đáp án đúng).
    public PublicTestDetail getBySlug(AuthUserSession user, String slug) {
        requireStudent(user);
        var meta = repo.findPublishedBySlug(slug)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC."));
        return toDetail(meta);
    }

    // [#23 | Anh Đoàn] Lấy chi tiết đúng phiên bản bất biến của đề thi theo testId và versionId.
    public PublicTestDetail getById(AuthUserSession user, UUID testId, UUID versionId) {
        requireStudent(user);
        var meta = repo.findByIdAndVersion(testId, versionId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy phiên bản đề thi TOEIC."));
        return toDetail(meta);
    }

    // [#24 | Anh Đoàn] Kiểm tra học viên có lượt thi đang làm dở (in_progress) cho testSlug hay không.
    public InProgressAttemptResponse getInProgressBySlug(AuthUserSession user, String testSlug) {
        UUID studentId = requireStudent(user);
        var row = repo.findInProgressBySlug(studentId, testSlug);
        return new InProgressAttemptResponse(row.map(this::hydrateAttempt).orElse(null));
    }

    // [#25 | Anh Đoàn] Khởi tạo lượt thi mới (Full Test hoặc chọn Part), chặn trùng lượt in_progress và khởi tạo trạng thái audio.
    @Transactional
    public TestAttemptDto startAttempt(AuthUserSession user, StartAttemptRequest input) {
        UUID studentId = requireStudent(user);
        var meta = repo.findPublishedById(input.testId())
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC đang xuất bản."));
        if (repo.hasInProgressAttempt(studentId, meta.id())) {
            throw new ApiException(CONFLICT,
                    "Bạn đang có lượt thi làm dở cho đề thi này. Vui lòng tiếp tục hoặc hủy lượt cũ trước khi thi mới.");
        }

        var parts = repo.loadPublicParts(meta.testVersionId());
        Set<Integer> availablePartNums = new HashSet<>();
        for (var p : parts) {
            if (p.questionCount() > 0) availablePartNums.add(p.partNumber());
        }
        List<Integer> selectedParts;
        if (input.practiceMode() == PracticeMode.full) {
            selectedParts = parts.stream().filter(p -> p.questionCount() > 0)
                    .map(PublicTestPart::partNumber).sorted().toList();
            if (selectedParts.isEmpty()) {
                selectedParts = input.selectedParts().stream().distinct().sorted().toList();
            }
        } else {
            selectedParts = input.selectedParts().stream().distinct().sorted()
                    .filter(availablePartNums::contains).toList();
            if (selectedParts.isEmpty()) {
                throw new ApiException(BAD_REQUEST, "Các Part đã chọn không có câu hỏi khả dụng trong đề thi này.");
            }
        }

        int firstPart = selectedParts.getFirst();
        boolean hasListening = selectedParts.stream().anyMatch(p -> p <= 4);
        OffsetDateTime startedAt = OffsetDateTime.now(clock);
        OffsetDateTime deadlineAt = startedAt.plusMinutes(input.selectedDurationMinutes());

        var initialAudioKeys = buildInitialAudioEntries(parts, Set.copyOf(selectedParts));
        boolean listeningCompleted = !hasListening || initialAudioKeys.isEmpty();

        UUID attemptId;
        try {
            attemptId = repo.insertAttempt(studentId, user.userId(), meta.id(), meta.testVersionId(),
                    input.practiceMode().name(), selectedParts, input.selectedDurationMinutes(),
                    startedAt, deadlineAt, firstPart, listeningCompleted);
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Bạn đang có lượt thi làm dở cho đề thi này.");
        }

        for (var entry : initialAudioKeys) {
            repo.insertInitialAudioState(attemptId, entry.audioGroupKey(), entry.partNumber(), entry.audioUrl());
        }
        return hydrateAttempt(repo.findAttempt(attemptId, studentId).orElseThrow());
    }

    // [#26 | Anh Đoàn] Lấy trạng thái hiện tại, đáp án, câu gắn cờ và trạng thái audio của 1 lượt thi.
    public TestAttemptDto getAttempt(AuthUserSession user, UUID attemptId) {
        UUID studentId = requireStudent(user);
        var row = repo.findAttempt(attemptId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lượt thi."));
        return hydrateAttempt(row);
    }

    // [#27 | Anh Đoàn] Lưu tiến độ làm bài (đáp án, cờ xem lại, trạng thái audio đơn điệu 1 lần, tạm dừng đồng hồ máy chủ).
    @Transactional
    public TestAttemptDto saveProgress(AuthUserSession user, UUID attemptId, SaveAttemptProgressRequest input) {
        UUID studentId = requireStudent(user);
        var attempt = repo.lockAttempt(attemptId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lượt thi."));
        if (!"in_progress".equals(attempt.status())) {
            throw new ApiException(CONFLICT, "Lượt thi đã kết thúc, không thể cập nhật tiến độ.");
        }

        if (input.answers() != null && !input.answers().isEmpty()) {
            var validOptions = repo.validOptionsByQuestion(attempt.testVersionId());
            for (var entry : input.answers().entrySet()) {
                UUID qId = parseUuidOrNull(entry.getKey());
                if (qId == null || !validOptions.containsKey(qId)) continue;
                UUID optId = parseUuidOrNull(entry.getValue());
                if (optId != null && !validOptions.get(qId).contains(optId)) continue;
                repo.upsertAnswer(attemptId, qId, optId);
            }
        }

        if (input.flaggedQuestionIds() != null) {
            var validQs = repo.validQuestionIds(attempt.testVersionId());
            Set<UUID> validFlags = new LinkedHashSet<>();
            for (String raw : input.flaggedQuestionIds()) {
                UUID qId = parseUuidOrNull(raw);
                if (qId != null && validQs.contains(qId)) validFlags.add(qId);
            }
            repo.syncFlags(attemptId, validFlags);
        }

        if (input.audioStates() != null && !input.audioStates().isEmpty()) {
            var existingAudio = repo.loadAudioStates(attemptId).stream()
                    .collect(java.util.stream.Collectors.toMap(ToeicExamRepository.AudioStateRow::audioGroupKey, a -> a));
            for (var entry : input.audioStates().entrySet()) {
                var val = entry.getValue();
                if (val == null || val.status() == null) continue;
                String key = val.audioGroupId() != null && !val.audioGroupId().isBlank()
                        ? val.audioGroupId().strip() : entry.getKey();
                var prev = existingAudio.get(key);
                int partNum = val.partNumber() != null && val.partNumber() >= 1 && val.partNumber() <= 4
                        ? val.partNumber()
                        : (prev != null ? prev.partNumber() : 1);
                String audioUrl = prev != null ? prev.audioUrl() : (val.audioUrl() == null ? "" : val.audioUrl());
                repo.upsertAudioStateMonotonic(attemptId, key, partNum, audioUrl, val.status().name());
            }
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        OffsetDateTime nextDeadline = attempt.deadlineAt();
        OffsetDateTime nextTimerPaused = attempt.timerPausedAt();
        String nextStage = input.currentStage() != null ? input.currentStage().name() : attempt.currentStage();

        boolean playbackStarted = input.audioStates() != null && input.audioStates().values().stream()
                .anyMatch(a -> a != null && a.status() == AudioPlaybackStatus.PLAYING);
        if (Boolean.TRUE.equals(input.pauseForReload())) {
            // Chỉ lưu mốc giờ máy chủ. Không cộng thời gian do client khai báo, không hồi sinh lượt hết giờ.
            if (attempt.timerPausedAt() == null && "questions".equals(attempt.currentStage())
                    && "questions".equals(nextStage) && now.isBefore(attempt.deadlineAt())) {
                nextTimerPaused = now;
            }
        } else if ("questions".equals(nextStage) && attempt.timerPausedAt() != null
                && (input.currentStage() == AttemptStage.questions || playbackStarted)) {
            var elapsed = Duration.between(attempt.timerPausedAt(), now);
            if (!elapsed.isNegative()) nextDeadline = attempt.deadlineAt().plus(elapsed);
            nextTimerPaused = null;
        } else if ("part_intro".equals(nextStage) && attempt.timerPausedAt() == null) {
            nextTimerPaused = now;
        }

        Set<Integer> mergedIntroduced = new TreeSet<>(repo.parseIntList(attempt.introducedPartsJson()));
        if (input.introducedParts() != null) {
            for (Integer p : input.introducedParts()) {
                if (p != null && p >= 1 && p <= 7) mergedIntroduced.add(p);
            }
        }
        int nextPart = input.currentPartNumber() != null ? input.currentPartNumber() : attempt.currentPartNumber();
        UUID nextQuestion = input.currentQuestionId() != null ? input.currentQuestionId() : attempt.currentQuestionId();

        var latestAudio = repo.loadAudioStates(attemptId);
        boolean allAudioDone = latestAudio.isEmpty() || latestAudio.stream()
                .allMatch(a -> "COMPLETED".equals(a.playbackStatus()) || "LOCKED".equals(a.playbackStatus()));
        boolean listeningCompleted = attempt.listeningCompleted() || allAudioDone
                || Boolean.TRUE.equals(input.listeningCompleted());
        boolean listeningNotice = input.listeningJustCompletedNotice() != null
                ? input.listeningJustCompletedNotice()
                : (!attempt.listeningCompleted() && listeningCompleted);

        repo.updateAttemptProgress(attemptId, nextDeadline, nextTimerPaused, List.copyOf(mergedIntroduced),
                nextPart, nextStage, nextQuestion, listeningCompleted, listeningNotice);
        return hydrateAttempt(repo.findAttempt(attemptId, studentId).orElseThrow());
    }

    // [#29 | Anh Đoàn] Hủy bỏ lượt thi đang làm dở (chuyển trạng thái sang discarded).
    @Transactional
    public MessageResponse discardAttempt(AuthUserSession user, UUID attemptId) {
        UUID studentId = requireStudent(user);
        var attempt = repo.lockAttempt(attemptId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lượt thi."));
        if ("in_progress".equals(attempt.status())) {
            repo.discardAttempt(attemptId);
        }
        return new MessageResponse("Đã hủy lượt thi đang làm dở.");
    }

    // [#28 | Anh Đoàn] Nộp bài thi TOEIC và chấm điểm hoàn toàn trên server, quy đổi thang điểm 5–495 và tăng lượt thi.
    @Transactional
    public TestAttemptResultDto submitAttempt(AuthUserSession user, UUID attemptId, SubmitAttemptRequest input) {
        UUID studentId = requireStudent(user);
        var attempt = repo.lockAttempt(attemptId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lượt thi."));
        if ("discarded".equals(attempt.status())) {
            throw new ApiException(CONFLICT, "Lượt thi đã bị hủy, không thể nộp bài.");
        }
        var existingResult = repo.findResult(attemptId);
        if (existingResult.isPresent()) {
            return buildResultDto(attempt, existingResult.get());
        }

        String finalStatus = input != null && input.reason() == SubmitReason.expired ? "expired" : "submitted";
        OffsetDateTime submittedAt = OffsetDateTime.now(clock);
        var selectedParts = repo.parseIntList(attempt.selectedPartsJson());
        Set<Integer> selectedSet = new HashSet<>(selectedParts);

        var answers = repo.loadAnswers(attemptId);
        Map<UUID, UUID> selectedByQuestion = new HashMap<>();
        Set<UUID> flaggedSet = new HashSet<>();
        for (var a : answers) {
            if (a.selectedOptionId() != null) selectedByQuestion.put(a.questionId(), a.selectedOptionId());
            if (a.isFlagged()) flaggedSet.add(a.questionId());
        }

        var allVersionQuestions = repo.loadGradingQuestions(attempt.testVersionId());
        Set<Integer> allVersionParts = new HashSet<>();
        Map<Integer, List<ToeicExamRepository.GradingQuestion>> activeByPart = new TreeMap<>();
        for (var q : allVersionQuestions) {
            allVersionParts.add(q.partNumber());
            if (selectedSet.contains(q.partNumber())) {
                activeByPart.computeIfAbsent(q.partNumber(), k -> new ArrayList<>()).add(q);
            }
        }

        int totalQ = 0, answered = 0, correct = 0, incorrect = 0, unanswered = 0;
        int lcCorrect = 0, lcTotal = 0, rcCorrect = 0, rcTotal = 0;
        List<PartPerformanceStat> partStats = new ArrayList<>();
        Map<String, QuestionReviewDetail> reviews = new LinkedHashMap<>();

        for (var entry : activeByPart.entrySet()) {
            int pNum = entry.getKey();
            var qs = entry.getValue();
            String section = pNum <= 4 ? "listening" : "reading";
            int pTotal = 0, pCorrect = 0, pIncorrect = 0, pUnanswered = 0;
            for (var q : qs) {
                pTotal++;
                totalQ++;
                if ("listening".equals(section)) lcTotal++;
                else rcTotal++;

                UUID picked = selectedByQuestion.get(q.questionId());
                boolean isAnswered = picked != null;
                boolean isCorrect = isAnswered && picked.equals(q.correctOptionId());
                if (!isAnswered) {
                    pUnanswered++;
                    unanswered++;
                } else {
                    answered++;
                    if (isCorrect) {
                        pCorrect++;
                        correct++;
                        if ("listening".equals(section)) lcCorrect++;
                        else rcCorrect++;
                    } else {
                        pIncorrect++;
                        incorrect++;
                    }
                }
                String explanation = q.explanation().isBlank()
                        ? "Đáp án được đối chiếu theo bộ tiêu chuẩn chấm thi TOEIC của hệ thống."
                        : q.explanation();
                reviews.put(q.questionId().toString(), new QuestionReviewDetail(
                        q.questionId(), q.questionNumber(), pNum, picked, q.correctOptionId(),
                        isCorrect, flaggedSet.contains(q.questionId()), explanation, q.transcript(), q.translation()));
            }
            double pAcc = pTotal > 0 ? Math.round((pCorrect * 100.0) / pTotal) : 0;
            String eval = pAcc >= 75 ? "Tốt" : (pAcc >= 50 ? "Khá" : "Cần cải thiện");
            String[] labels = PART_LABELS.getOrDefault(pNum, new String[] { "Part " + pNum, "Part " + pNum });
            partStats.add(new PartPerformanceStat(pNum, labels[0], labels[1], section,
                    pTotal, pCorrect, pIncorrect, pUnanswered, pAcc, eval));
        }

        double accuracyPercent = totalQ > 0 ? Math.round((correct * 100.0) / totalQ) : 0;
        boolean fullEligible = "full".equals(attempt.practiceMode())
                || (!allVersionParts.isEmpty() && selectedSet.containsAll(allVersionParts));

        var meta = repo.findByIdAndVersion(attempt.testId(), attempt.testVersionId()).orElse(null);
        UUID conversionId = meta != null && meta.versionConversionTableId() != null
                ? meta.versionConversionTableId()
                : (meta != null && meta.conversionTableId() != null
                        ? meta.conversionTableId()
                        : conversions.findActiveTableId().orElse(null));

        Integer lcScore = null, rcScore = null, totalScore = null;
        if (fullEligible && lcTotal > 0 && rcTotal > 0) {
            int lcRaw = (int) Math.min(100, Math.max(0, Math.round((lcCorrect * 100.0) / lcTotal)));
            int rcRaw = (int) Math.min(100, Math.max(0, Math.round((rcCorrect * 100.0) / rcTotal)));
            lcScore = repo.scaleListening(conversionId, lcRaw).orElseGet(() -> fallbackListening(lcRaw));
            rcScore = repo.scaleReading(conversionId, rcRaw).orElseGet(() -> fallbackReading(rcRaw));
            totalScore = lcScore + rcScore;
        }

        int maxAllowedSec = attempt.selectedDurationMinutes() * 60;
        long totalIntroPausedSec = Math.max(0L,
                Duration.between(attempt.startedAt(), attempt.deadlineAt()).getSeconds() - maxAllowedSec);
        long rawElapsedSec = Math.max(1L,
                Duration.between(attempt.startedAt(), submittedAt).getSeconds() - totalIntroPausedSec);
        int actualDurationSec = (int) Math.min(maxAllowedSec, rawElapsedSec);

        List<Integer> strongParts = partStats.stream().filter(p -> p.accuracyPercent() >= 70)
                .map(PartPerformanceStat::partNumber).toList();
        List<Integer> improvementParts = partStats.stream().filter(p -> p.accuracyPercent() < 70)
                .map(PartPerformanceStat::partNumber).toList();

        repo.markAttemptSubmitted(attemptId, finalStatus, submittedAt);
        repo.insertResult(attemptId, attempt.testVersionId(), conversionId, fullEligible, actualDurationSec,
                totalQ, answered, correct, incorrect, unanswered, accuracyPercent, lcCorrect, lcTotal,
                rcCorrect, rcTotal, lcScore, rcScore, totalScore, partStats, strongParts, improvementParts);
        repo.incrementTestAttemptsCount(attempt.testId());

        return new TestAttemptResultDto(attemptId, attempt.testId(), attempt.testVersionId(), attempt.testSlug(),
                attempt.testCode(), attempt.testTitle(), attempt.practiceMode(), fullEligible, selectedParts,
                attempt.selectedDurationMinutes(), attempt.startedAt(), attempt.deadlineAt(), submittedAt,
                actualDurationSec, finalStatus, totalQ, answered, correct, incorrect, unanswered,
                accuracyPercent, lcCorrect, lcTotal, rcCorrect, rcTotal, lcScore, rcScore, totalScore,
                partStats, strongParts, improvementParts, reviews);
    }

    // [#30 | Anh Đoàn] Xem kết quả chi tiết kèm lời giải/transcript sau khi nộp bài.
    public TestAttemptResultDto getResult(AuthUserSession user, UUID attemptId) {
        UUID studentId = requireStudent(user);
        var attempt = repo.findAttempt(attemptId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lượt thi."));
        var result = repo.findResult(attemptId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Lượt thi chưa có kết quả chấm điểm."));
        return buildResultDto(attempt, result);
    }

    // [#31 | Anh Đoàn] Xem danh sách lịch sử các lượt thi của học viên (lọc theo đề, trạng thái, khoảng ngày và sắp xếp).
    public List<TestHistoryRecordDto> listHistory(AuthUserSession user, String testSlug, String status,
            LocalDate fromDate, LocalDate toDate, HistorySortOrder sortOrder) {
        UUID studentId = requireStudent(user);
        var attempts = repo.listStudentHistoryAttempts(studentId);
        Map<UUID, Integer> seqByTest = new HashMap<>();
        List<TestHistoryRecordDto> records = new ArrayList<>();

        for (var row : attempts) {
            int seq = seqByTest.merge(row.testId(), 1, Integer::sum);
            if (testSlug != null && !testSlug.isBlank() && !testSlug.strip().equals(row.testSlug())) continue;
            if (status != null && !status.isBlank() && !"all".equalsIgnoreCase(status) && !status.equals(row.status())) {
                continue;
            }
            LocalDate startedDay = row.startedAt().atZoneSameInstant(clock.getZone()).toLocalDate();
            if (fromDate != null && startedDay.isBefore(fromDate)) continue;
            if (toDate != null && startedDay.isAfter(toDate)) continue;

            var attemptDto = hydrateAttempt(row);
            var resultDto = repo.findResult(row.id()).map(r -> buildResultDto(row, r)).orElse(null);
            records.add(new TestHistoryRecordDto(attemptDto, resultDto, seq));
        }

        Comparator<TestHistoryRecordDto> cmp = Comparator.comparing(r -> r.attempt().startedAt());
        if (sortOrder == null || sortOrder == HistorySortOrder.newest) {
            cmp = cmp.reversed();
        }
        records.sort(cmp);
        return records;
    }

    // [#32 | Anh Đoàn] Xem chi tiết 1 lượt thi trong lịch sử (bài làm, kết quả và đúng phiên bản đề thi lúc làm).
    public TestHistoryDetailDto getHistoryDetail(AuthUserSession user, UUID attemptId) {
        UUID studentId = requireStudent(user);
        var row = repo.findAttempt(attemptId, studentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lượt thi trong lịch sử."));
        if ("discarded".equals(row.status())) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy lượt thi trong lịch sử.");
        }
        var attemptDto = hydrateAttempt(row);
        var resultDto = repo.findResult(attemptId).map(r -> buildResultDto(row, r)).orElse(null);
        var testDto = repo.findByIdAndVersion(row.testId(), row.testVersionId()).map(this::toDetail).orElse(null);
        return new TestHistoryDetailDto(attemptDto, resultDto, testDto);
    }

    private PublicTestCatalogItem toCatalogItem(ToeicExamRepository.PublishedTestMeta m) {
        return new PublicTestCatalogItem(m.id(), m.code(), m.slug(), m.title(), m.collectionGroup(),
                m.skillCategory(), m.difficulty(), m.durationMinutes(), m.totalQuestions(),
                m.standardTotalQuestions(), m.attemptsCount(), m.status(), m.activeVersionNumber(),
                m.thumbnailUrl());
    }

    private PublicTestDetail toDetail(ToeicExamRepository.PublishedTestMeta m) {
        var parts = repo.loadPublicParts(m.testVersionId());
        int totalQ = parts.stream().mapToInt(PublicTestPart::questionCount).sum();
        var durOpts = repo.parseIntList(m.availableDurationOptionsJson());
        if (durOpts.isEmpty()) durOpts = List.of(15, 30, 45, 60, 90, 120);
        return new PublicTestDetail(m.id(), m.code(), m.slug(), m.title(), m.collectionGroup(),
                m.skillCategory(), m.difficulty(), m.durationMinutes(), totalQ, m.standardTotalQuestions(),
                m.attemptsCount(), m.status(), m.activeVersionNumber(), m.thumbnailUrl(), m.testVersionId(),
                m.allowPartSelection(), durOpts, m.sampleCheckAudioUrl(), parts);
    }

    private TestAttemptDto hydrateAttempt(ToeicExamRepository.AttemptRow row) {
        var answerRows = repo.loadAnswers(row.id());
        Map<String, String> answers = new LinkedHashMap<>();
        List<String> flagged = new ArrayList<>();
        for (var a : answerRows) {
            if (a.selectedOptionId() != null) answers.put(a.questionId().toString(), a.selectedOptionId().toString());
            if (a.isFlagged()) flagged.add(a.questionId().toString());
        }
        Map<String, AudioGroupState> audioStates = new LinkedHashMap<>();
        for (var au : repo.loadAudioStates(row.id())) {
            audioStates.put(au.audioGroupKey(), new AudioGroupState(au.audioGroupKey(), au.partNumber(),
                    au.audioUrl(), au.playbackStatus(), au.startedAt(), au.completedAt()));
        }
        return new TestAttemptDto(row.id(), row.studentId(), row.testId(), row.testVersionId(), row.testSlug(),
                row.testCode(), row.testTitle(), row.practiceMode(), repo.parseIntList(row.selectedPartsJson()),
                row.selectedDurationMinutes(), row.startedAt(), row.deadlineAt(), row.timerPausedAt(),
                row.submittedAt(), row.status(), answers, flagged, audioStates,
                repo.parseIntList(row.introducedPartsJson()), row.currentPartNumber(), row.currentStage(),
                row.currentQuestionId(), row.listeningCompleted(), row.listeningJustCompletedNotice());
    }

    private TestAttemptResultDto buildResultDto(ToeicExamRepository.AttemptRow attempt,
            ToeicExamRepository.ResultRow result) {
        var selectedParts = repo.parseIntList(attempt.selectedPartsJson());
        Set<Integer> selectedSet = new HashSet<>(selectedParts);
        var answers = repo.loadAnswers(attempt.id());
        Map<UUID, UUID> pickedByQ = new HashMap<>();
        Set<UUID> flaggedSet = new HashSet<>();
        for (var a : answers) {
            if (a.selectedOptionId() != null) pickedByQ.put(a.questionId(), a.selectedOptionId());
            if (a.isFlagged()) flaggedSet.add(a.questionId());
        }
        Map<String, QuestionReviewDetail> reviews = new LinkedHashMap<>();
        for (var q : repo.loadGradingQuestions(attempt.testVersionId())) {
            if (!selectedSet.contains(q.partNumber())) continue;
            UUID picked = pickedByQ.get(q.questionId());
            boolean isCorrect = picked != null && picked.equals(q.correctOptionId());
            String explanation = q.explanation().isBlank()
                    ? "Đáp án được đối chiếu theo bộ tiêu chuẩn chấm thi TOEIC của hệ thống."
                    : q.explanation();
            reviews.put(q.questionId().toString(), new QuestionReviewDetail(
                    q.questionId(), q.questionNumber(), q.partNumber(), picked, q.correctOptionId(),
                    isCorrect, flaggedSet.contains(q.questionId()), explanation, q.transcript(), q.translation()));
        }
        return new TestAttemptResultDto(attempt.id(), attempt.testId(), attempt.testVersionId(), attempt.testSlug(),
                attempt.testCode(), attempt.testTitle(), attempt.practiceMode(), result.isFullTestScoreEligible(),
                selectedParts, attempt.selectedDurationMinutes(), attempt.startedAt(), attempt.deadlineAt(),
                attempt.submittedAt(), result.actualDurationSeconds(), attempt.status(), result.totalQuestions(),
                result.answeredCount(), result.correctCount(), result.incorrectCount(), result.unansweredCount(),
                result.accuracyPercent(), result.listeningCorrect(), result.listeningTotal(),
                result.readingCorrect(), result.readingTotal(), result.convertedListeningScore(),
                result.convertedReadingScore(), result.convertedTotalScore(),
                repo.parsePartStats(result.partStatsJson()), repo.parseIntList(result.strongPartsJson()),
                repo.parseIntList(result.improvementPartsJson()), reviews);
    }

    private record InitialAudioEntry(String audioGroupKey, int partNumber, String audioUrl) {}

    private static List<InitialAudioEntry> buildInitialAudioEntries(List<PublicTestPart> parts,
            Set<Integer> selectedParts) {
        Map<String, InitialAudioEntry> entries = new LinkedHashMap<>();
        for (var part : parts) {
            if (!selectedParts.contains(part.partNumber()) || !"listening".equals(part.section())) continue;
            for (var grp : part.questionGroups()) {
                boolean hasGroupAudio = grp.audioUrl() != null && !grp.audioUrl().isBlank();
                boolean anyQAudio = grp.questions().stream().anyMatch(q -> q.audioUrl() != null && !q.audioUrl().isBlank());
                boolean multiShared = grp.questions().size() > 1 && (hasGroupAudio || !anyQAudio)
                        && (hasGroupAudio || (grp.imageUrl() != null && !grp.imageUrl().isBlank())
                                || (grp.passageText() != null && !grp.passageText().isBlank()));
                String grpKey = grp.audioGroupId() != null && !grp.audioGroupId().isBlank()
                        ? grp.audioGroupId() : grp.id().toString();
                if (multiShared) {
                    if (hasGroupAudio) {
                        entries.putIfAbsent(grpKey, new InitialAudioEntry(grpKey, part.partNumber(), grp.audioUrl()));
                    }
                } else {
                    for (var q : grp.questions()) {
                        boolean qAudio = q.audioUrl() != null && !q.audioUrl().isBlank();
                        if (qAudio && !hasGroupAudio) {
                            String qKey = q.id().toString();
                            entries.putIfAbsent(qKey, new InitialAudioEntry(qKey, part.partNumber(), q.audioUrl()));
                        } else if (hasGroupAudio) {
                            entries.putIfAbsent(grpKey, new InitialAudioEntry(grpKey, part.partNumber(), grp.audioUrl()));
                        }
                    }
                }
            }
        }
        return List.copyOf(entries.values());
    }

    private static int fallbackListening(int raw) {
        if (raw <= 0) return 5;
        if (raw <= 75) return (raw + 2) * 5;
        if (raw <= 95) return (raw + 3) * 5;
        return 495;
    }

    private static int fallbackReading(int raw) {
        if (raw <= 2) return 5;
        return (raw - 1) * 5;
    }

    private static UUID parseUuidOrNull(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return UUID.fromString(raw.strip());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static UUID requireStudent(AuthUserSession user) {
        if (!"CLIENT".equals(user.portalType()) || !"STUDENT".equals(user.role())
                || !"CLIENT".equals(user.scopeType()) || user.studentId() == null) {
            throw new ApiException(FORBIDDEN, "Chỉ học viên mới có quyền truy cập khu vực Test Online.");
        }
        return user.studentId();
    }
}
