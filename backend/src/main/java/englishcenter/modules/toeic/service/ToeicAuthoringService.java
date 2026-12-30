package englishcenter.modules.toeic.service;

import java.text.Normalizer;
import java.util.*;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;
import englishcenter.modules.toeic.repository.ToeicAuthoringRepository;
import englishcenter.modules.toeic.repository.ToeicConversionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Anh Đoàn] Phase 11 · Nghiệp vụ soạn thảo, quản lý working draft, nhân bản và xuất bản đề thi TOEIC (API #79–87).
@Service
@Transactional(readOnly = true)
public class ToeicAuthoringService {
    private static final List<Integer> DEFAULT_DURATION_OPTIONS = List.of(15, 30, 45, 60, 90, 120);

    private final ToeicAuthoringRepository repo;
    private final ToeicConversionRepository conversions;

    public ToeicAuthoringService(ToeicAuthoringRepository repo, ToeicConversionRepository conversions) {
        this.repo = repo;
        this.conversions = conversions;
    }

    // [#79 | Anh Đoàn] Lấy danh sách đề thi TOEIC trong kho biên tập kèm số câu hỏi và số lỗi kiểm định.
    public List<TestSummary> list(AuthUserSession user, TestStatus status, String collectionGroup, String q) {
        requireAdmin(user, "tests.view");
        return repo.listTests(status, collectionGroup, q).stream().map(this::toSummary).toList();
    }

    // [#80 | Anh Đoàn] Xem chi tiết cấu trúc 7 Part, đáp án, lịch sử phiên bản và working draft (nếu có) của đề thi.
    public TestDetail detail(AuthUserSession user, UUID id) {
        requireAdmin(user, "tests.view");
        var test = repo.findTest(id)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC."));
        return toDetail(test);
    }

    // [#81 | Anh Đoàn] Khởi tạo bản nháp đề thi TOEIC L&R mới gồm sẵn 7 Part trống với mã và slug duy nhất.
    @Transactional
    public TestDetail createDraft(AuthUserSession user, CreateDraftTestRequest input) {
        requireAdmin(user, "tests.create");
        String title = input.title().strip();
        String collectionGroup = input.collectionGroup() == null || input.collectionGroup().isBlank()
                ? "Chung"
                : input.collectionGroup().strip();
        UUID conversionId = resolveConversionTableId(input.conversionTableId(), true);

        String shortHex = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
        String code = "TOEIC-" + shortHex;
        String slug = buildUniqueSlug(title, shortHex.toLowerCase(Locale.ROOT));

        UUID testId = repo.insertTest(code, slug, title, collectionGroup, "Trung bình", 120, 200, true,
                DEFAULT_DURATION_OPTIONS, "", "", conversionId, user.userId());
        UUID v1Id = repo.insertVersion(testId, 1, code + "@v1", conversionId, 0, false, null, "");
        repo.replaceVersionContent(v1Id, ToeicTestValidator.defaultEmptyParts(), Map.of());
        return toDetail(repo.findTest(testId).orElseThrow());
    }

    // [#82 | Anh Đoàn] Lưu biên tập đề thi (kiểm tra version, URL media; nếu đề đã xuất bản thì lưu vào working draft để giữ nguyên bản live).
    @Transactional
    public TestDetail update(AuthUserSession user, UUID id, UpdateTestRequest input) {
        requireAdmin(user, "tests.update");
        var test = repo.lockTest(id)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC."));
        if (test.version() != input.version()) {
            throw new ApiException(CONFLICT, "Đề thi đã được cập nhật trước đó. Vui lòng tải lại trang.");
        }

        UUID conversionId = input.conversionTableId() != null
                ? resolveConversionTableId(input.conversionTableId(), false)
                : test.conversionTableId();
        String title = input.title().strip();
        String collectionGroup = input.collectionGroup() == null
                ? test.collectionGroup()
                : (input.collectionGroup().isBlank() ? "Chung" : input.collectionGroup().strip());
        String difficulty = input.difficulty() == null || input.difficulty().isBlank()
                ? test.difficulty()
                : input.difficulty().strip();
        int durationMinutes = input.durationMinutes() == null ? test.durationMinutes() : input.durationMinutes();
        boolean allowPartSelection = input.allowPartSelection() == null
                ? test.allowPartSelection()
                : input.allowPartSelection();
        List<Integer> durationOptions = input.availableDurationOptions() == null || input.availableDurationOptions().isEmpty()
                ? repo.parseIntList(test.availableDurationOptionsJson())
                : input.availableDurationOptions().stream().filter(d -> d != null && d > 0).distinct().sorted().toList();
        if (durationOptions.isEmpty()) durationOptions = DEFAULT_DURATION_OPTIONS;
        String thumbnailUrl = input.thumbnailUrl() == null ? test.thumbnailUrl() : input.thumbnailUrl().strip();
        String sampleAudio = input.sampleCheckAudioUrl() == null
                ? test.sampleCheckAudioUrl()
                : input.sampleCheckAudioUrl().strip();

        var brokenMedia = ToeicTestValidator.collectBrokenMediaErrors(thumbnailUrl, sampleAudio, input.parts());
        if (!brokenMedia.isEmpty()) {
            throw new ApiException(BAD_REQUEST, brokenMedia.getFirst());
        }

        var normalized = ToeicTestValidator.renumberAndNormalize(input.parts(), input.answerKeys(), false);
        if (repo.updateTestMetadata(id, title, collectionGroup, difficulty, conversionId, durationMinutes,
                allowPartSelection, durationOptions, thumbnailUrl, sampleAudio, input.version()) != 1) {
            throw new ApiException(CONFLICT, "Đề thi đã thay đổi. Vui lòng tải lại trang.");
        }

        if (isImmutable(test)) {
            repo.upsertWorkingDraft(id, test.activeVersionNumber(), normalized.parts(), normalized.answerKeys(),
                    user.userId());
        } else {
            UUID v1Id = repo.findVersionId(id, 1)
                    .orElseGet(() -> repo.insertVersion(id, 1, test.code() + "@v1", conversionId,
                            normalized.totalQuestions(), false, null, ""));
            repo.replaceVersionContent(v1Id, normalized.parts(), normalized.answerKeys());
            repo.updateDraftVersionMeta(v1Id, conversionId, normalized.totalQuestions());
            repo.deleteWorkingDraft(id);
        }
        return toDetail(repo.findTest(id).orElseThrow());
    }

    // [#83 | Anh Đoàn] Nhân bản đề thi có sẵn thành bản nháp mới độc lập (sinh mới toàn bộ UUID nhóm/câu hỏi/phương án).
    @Transactional
    public TestDetail cloneTest(AuthUserSession user, UUID sourceId) {
        requireAdmin(user, "tests.create");
        var source = repo.findTest(sourceId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi gốc cần nhân bản."));
        var content = loadEditableContent(source);
        var cloned = ToeicTestValidator.renumberAndNormalize(content.parts(), content.answerKeys(), true);

        String shortHex = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
        String code = "TOEIC-" + shortHex;
        String rawTitle = source.title() + " (Bản nhân bản)";
        String title = rawTitle.length() > 220 ? rawTitle.substring(0, 220).strip() : rawTitle;
        String slug = buildUniqueSlug(title, shortHex.toLowerCase(Locale.ROOT));

        UUID newTestId = repo.insertTest(code, slug, title, source.collectionGroup(), source.difficulty(),
                source.durationMinutes(), source.standardTotalQuestions(), source.allowPartSelection(),
                repo.parseIntList(source.availableDurationOptionsJson()), source.thumbnailUrl(),
                source.sampleCheckAudioUrl(), source.conversionTableId(), user.userId());
        UUID v1Id = repo.insertVersion(newTestId, 1, code + "@v1", source.conversionTableId(),
                cloned.totalQuestions(), false, null, "");
        repo.replaceVersionContent(v1Id, cloned.parts(), cloned.answerKeys());
        return toDetail(repo.findTest(newTestId).orElseThrow());
    }

    // [#84 | Anh Đoàn] Mở bản nháp chỉnh sửa (working draft) sao chép từ phiên bản đang phát hành.
    @Transactional
    public TestDetail openWorkingDraft(AuthUserSession user, UUID id) {
        requireAdmin(user, "tests.update");
        var test = repo.lockTest(id)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC."));
        if (repo.findWorkingDraft(id).isEmpty()) {
            var live = loadLiveContent(test);
            repo.upsertWorkingDraft(id, test.activeVersionNumber(), live.parts(), live.answerKeys(), user.userId());
        }
        return toDetail(repo.findTest(id).orElseThrow());
    }

    // [#85 | Anh Đoàn] Hủy bỏ bản nháp chỉnh sửa đang mở mà không ảnh hưởng phiên bản đang phát hành.
    @Transactional
    public TestDetail discardWorkingDraft(AuthUserSession user, UUID id) {
        requireAdmin(user, "tests.update");
        repo.lockTest(id).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC."));
        repo.deleteWorkingDraft(id);
        return toDetail(repo.findTest(id).orElseThrow());
    }

    // [#86 | Anh Đoàn] Kiểm định toàn bộ đề thi và xuất bản phiên bản bất biến (v1 hoặc sinh UUID mới cho v2+).
    @Transactional
    public TestDetail publish(AuthUserSession user, UUID id, PublishTestRequest input) {
        requireAdmin(user, "tests.publish");
        var test = repo.lockTest(id)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC."));
        var candidate = loadEditableContent(test);
        var normalized = ToeicTestValidator.renumberAndNormalize(candidate.parts(), candidate.answerKeys(), false);
        var errors = ToeicTestValidator.validateForPublish(test.thumbnailUrl(), normalized.parts(),
                normalized.answerKeys());
        if (!errors.isEmpty()) {
            throw new ApiException(BAD_REQUEST,
                    "Không thể xuất bản do còn " + errors.size() + " lỗi bắt buộc: " + errors.getFirst());
        }

        UUID conversionId = test.conversionTableId() != null
                ? test.conversionTableId()
                : conversions.findActiveTableId().orElse(null);
        String rawNote = input == null || input.changeNote() == null ? "" : input.changeNote().strip();

        if (test.activeVersionNumber() == 0) {
            String changeNote = rawNote.isEmpty() ? "Xuất bản phiên bản v1." : rawNote;
            UUID v1Id = repo.findVersionId(id, 1)
                    .orElseGet(() -> repo.insertVersion(id, 1, test.code() + "@v1", conversionId,
                            normalized.totalQuestions(), false, null, changeNote));
            repo.replaceVersionContent(v1Id, normalized.parts(), normalized.answerKeys());
            repo.markVersionPublished(v1Id, conversionId, normalized.totalQuestions(), user.userId(), changeNote);
            repo.deleteWorkingDraft(id);
            repo.updateTestPublishedState(id, 1);
        } else {
            int nextVersion = Math.max(test.activeVersionNumber(), repo.maxVersionNumber(id)) + 1;
            String changeNote = rawNote.isEmpty() ? "Xuất bản phiên bản v" + nextVersion + "." : rawNote;
            var snapshot = ToeicTestValidator.renumberAndNormalize(normalized.parts(), normalized.answerKeys(), true);
            UUID newVersionId = repo.insertVersion(id, nextVersion, test.code() + "@v" + nextVersion, conversionId,
                    snapshot.totalQuestions(), true, user.userId(), changeNote);
            repo.replaceVersionContent(newVersionId, snapshot.parts(), snapshot.answerKeys());
            repo.deleteWorkingDraft(id);
            repo.updateTestPublishedState(id, nextVersion);
        }
        return toDetail(repo.findTest(id).orElseThrow());
    }

    // [#87 | Anh Đoàn] Đổi trạng thái đề thi (published / hidden / archived; kiểm định lại khi khôi phục published).
    @Transactional
    public TestSummary updateStatus(AuthUserSession user, UUID id, UpdateTestStatusRequest input) {
        requireAdmin(user, "tests.publish");
        var test = repo.lockTest(id)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy đề thi TOEIC."));
        if (input.status() == TestStatus.published) {
            if (test.activeVersionNumber() <= 0) {
                throw new ApiException(BAD_REQUEST,
                        "Đề thi chưa từng được xuất bản. Hãy mở màn hình soạn thảo để kiểm định và xuất bản.");
            }
            var live = loadLiveContent(test);
            var errors = ToeicTestValidator.validateForPublish(test.thumbnailUrl(), live.parts(), live.answerKeys());
            if (!errors.isEmpty()) {
                throw new ApiException(BAD_REQUEST,
                        "Đề thi còn " + errors.size() + " lỗi chưa đạt điều kiện xuất bản: " + errors.getFirst());
            }
        }
        repo.updateTestStatus(id, input.status());
        return toSummary(repo.findTest(id).orElseThrow());
    }

    private TestSummary toSummary(ToeicAuthoringRepository.TestRow test) {
        var content = loadEditableContent(test);
        int totalQuestions = countQuestions(content.parts());
        int errorCount = ToeicTestValidator.validateForPublish(test.thumbnailUrl(), content.parts(),
                content.answerKeys()).size();
        return new TestSummary(test.id(), test.code(), test.slug(), test.title(), test.collectionGroup(),
                test.skillCategory(), test.difficulty(), test.conversionTableId(), test.conversionTableCode(),
                test.status(), test.activeVersionNumber(), test.attemptsCount(), totalQuestions, errorCount,
                test.hasWorkingDraft(), test.updatedAt());
    }

    private TestDetail toDetail(ToeicAuthoringRepository.TestRow test) {
        var live = loadLiveContent(test);
        var workingDraft = repo.findWorkingDraft(test.id()).orElse(null);
        var effectiveParts = workingDraft != null ? workingDraft.parts() : live.parts();
        var effectiveKeys = workingDraft != null ? workingDraft.answerKeys() : live.answerKeys();
        int totalQuestions = countQuestions(effectiveParts);
        int errorCount = ToeicTestValidator.validateForPublish(test.thumbnailUrl(), effectiveParts, effectiveKeys)
                .size();
        return new TestDetail(test.id(), test.code(), test.slug(), test.title(), test.collectionGroup(),
                test.skillCategory(), test.difficulty(), test.conversionTableId(), test.conversionTableCode(),
                test.status(), test.activeVersionNumber(), test.attemptsCount(), totalQuestions, errorCount,
                workingDraft != null, test.updatedAt(), test.durationMinutes(), test.standardTotalQuestions(),
                test.allowPartSelection(), repo.parseIntList(test.availableDurationOptionsJson()),
                test.thumbnailUrl(), test.sampleCheckAudioUrl(), repo.versionHistory(test.id()),
                live.parts(), live.answerKeys(), workingDraft, test.version());
    }

    private ToeicAuthoringRepository.VersionContent loadLiveContent(ToeicAuthoringRepository.TestRow test) {
        Optional<UUID> versionId = test.activeVersionNumber() > 0
                ? repo.findVersionId(test.id(), test.activeVersionNumber())
                : repo.findVersionId(test.id(), 1).or(() -> repo.findLatestVersionId(test.id()));
        if (versionId.isEmpty()) {
            return new ToeicAuthoringRepository.VersionContent(ToeicTestValidator.defaultEmptyParts(), Map.of());
        }
        var loaded = repo.loadVersionContent(versionId.get());
        if (loaded.parts().isEmpty()) {
            return new ToeicAuthoringRepository.VersionContent(ToeicTestValidator.defaultEmptyParts(),
                    loaded.answerKeys());
        }
        return loaded;
    }

    private ToeicAuthoringRepository.VersionContent loadEditableContent(ToeicAuthoringRepository.TestRow test) {
        var wd = repo.findWorkingDraft(test.id());
        if (wd.isPresent()) {
            return new ToeicAuthoringRepository.VersionContent(wd.get().parts(), wd.get().answerKeys());
        }
        return loadLiveContent(test);
    }

    private UUID resolveConversionTableId(UUID requested, boolean defaultToActive) {
        if (requested != null) {
            if (!conversions.existsById(requested)) {
                throw new ApiException(BAD_REQUEST, "Không tìm thấy bảng quy đổi điểm TOEIC đã chọn.");
            }
            return requested;
        }
        return defaultToActive ? conversions.findActiveTableId().orElse(null) : null;
    }

    private static boolean isImmutable(ToeicAuthoringRepository.TestRow test) {
        return !"draft".equals(test.status()) || test.activeVersionNumber() > 0 || test.attemptsCount() > 0;
    }

    private static int countQuestions(List<AuthoringTestPart> parts) {
        int count = 0;
        for (var p : parts) {
            for (var g : p.groups()) {
                count += g.questions().size();
            }
        }
        return count;
    }

    private static String buildUniqueSlug(String title, String suffix) {
        String ascii = Normalizer.normalize(title, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replace('đ', 'd').replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        if (ascii.isEmpty()) ascii = "toeic";
        if (ascii.length() > 140) ascii = ascii.substring(0, 140).replaceAll("-+$", "");
        return ascii + "-" + suffix;
    }

    private static void requireAdmin(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())
                || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Tài khoản không có quyền thao tác ngân hàng đề thi TOEIC.");
        }
    }
}
