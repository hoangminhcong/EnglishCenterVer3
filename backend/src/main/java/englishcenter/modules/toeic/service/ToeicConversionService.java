package englishcenter.modules.toeic.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;
import englishcenter.modules.toeic.repository.ToeicConversionRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Anh Đoàn] Phase 11 · Nghiệp vụ quản lý và kích hoạt bảng quy đổi điểm TOEIC 0–100 câu đúng (API #74–78).
@Service
@Transactional(readOnly = true)
public class ToeicConversionService {
    private static final DateTimeFormatter CODE_DATE = DateTimeFormatter.BASIC_ISO_DATE;

    private final ToeicConversionRepository repo;
    private final Clock clock;

    public ToeicConversionService(ToeicConversionRepository repo, Clock clock) {
        this.repo = repo;
        this.clock = clock;
    }

    // [#74 | Anh Đoàn] Lấy danh sách tất cả bảng quy đổi điểm TOEIC kèm 101 dòng quy đổi Listening & Reading.
    public List<ConversionTable> list(AuthUserSession user) {
        requireAdminWithAny(user, "toeic_config.view", "tests.view");
        return repo.listAll();
    }

    // [#75 | Anh Đoàn] Tạo bảng quy đổi điểm TOEIC mới (kiểm tra trùng số câu đúng và bội số 5 điểm 5–495).
    @Transactional
    public ConversionTable create(AuthUserSession user, UpsertConversionRequest input) {
        requireAdminWithAny(user, "toeic_config.create");
        String title = input.title().strip();
        var rows = validateAndSortRows(input.rows());
        String versionCode = "CONV-" + LocalDate.now(clock).format(CODE_DATE) + "-"
                + UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase(Locale.ROOT);
        UUID id = repo.insertTable(versionCode, title, input.effectiveFrom(), user.userId());
        repo.replaceRows(id, rows);
        return repo.findById(id).orElseThrow();
    }

    // [#76 | Anh Đoàn] Cập nhật tên, ngày hiệu lực và danh sách mức điểm quy đổi của bảng.
    @Transactional
    public ConversionTable update(AuthUserSession user, UUID id, UpsertConversionRequest input) {
        requireAdminWithAny(user, "toeic_config.update");
        repo.lockTable(id).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy bảng quy đổi điểm TOEIC."));
        var rows = validateAndSortRows(input.rows());
        repo.updateTable(id, input.title().strip(), input.effectiveFrom());
        repo.replaceRows(id, rows);
        return repo.findById(id).orElseThrow();
    }

    // [#77 | Anh Đoàn] Xóa bảng quy đổi điểm (chặn xóa nếu đang active hoặc đang gắn với đề thi TOEIC).
    @Transactional
    public void delete(AuthUserSession user, UUID id) {
        requireAdminWithAny(user, "toeic_config.update");
        var table = repo.lockTable(id)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy bảng quy đổi điểm TOEIC."));
        if ("active".equals(table.status())) {
            throw new ApiException(CONFLICT,
                    "Không thể xóa bảng quy đổi đang áp dụng. Hãy kích hoạt bảng khác trước khi xóa.");
        }
        if (repo.isReferencedByTests(id)) {
            throw new ApiException(CONFLICT,
                    "Bảng quy đổi điểm đang được gắn với đề thi TOEIC, không thể xóa.");
        }
        try {
            repo.deleteTable(id);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(CONFLICT, "Bảng quy đổi điểm đang được sử dụng, không thể xóa.");
        }
    }

    // [#78 | Anh Đoàn] Kích hoạt bảng quy đổi chính thức (lưu trữ bảng active cũ nguyên tử trong cùng transaction).
    @Transactional
    public ConversionTable activate(AuthUserSession user, UUID id) {
        requireAdminWithAny(user, "toeic_config.activate");
        repo.lockTable(id).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy bảng quy đổi điểm TOEIC."));
        if (repo.countRows(id) <= 0) {
            throw new ApiException(BAD_REQUEST, "Không thể kích hoạt bảng quy đổi rỗng.");
        }
        repo.archiveOtherActiveTables(id);
        repo.setActive(id);
        return repo.findById(id).orElseThrow();
    }

    private static List<ConversionRow> validateAndSortRows(List<ConversionRowInput> rawRows) {
        Set<Integer> seen = new HashSet<>();
        List<ConversionRow> sorted = new ArrayList<>(rawRows.size());
        for (var r : rawRows) {
            int raw = r.rawCorrectCount();
            if (!seen.add(raw)) {
                throw new ApiException(BAD_REQUEST,
                        "Số câu đúng " + raw + " bị trùng lặp trong bảng quy đổi.");
            }
            int lc = r.listeningScaledScore();
            int rc = r.readingScaledScore();
            if (lc % 5 != 0 || rc % 5 != 0) {
                throw new ApiException(BAD_REQUEST,
                        "Điểm quy đổi Listening và Reading phải nằm trong khoảng 5–495 và chia hết cho 5.");
            }
            String label = r.correctCountLabel() == null || r.correctCountLabel().isBlank()
                    ? raw + " câu đúng"
                    : r.correctCountLabel().strip();
            sorted.add(new ConversionRow(raw, label, lc, rc));
        }
        sorted.sort(Comparator.comparingInt(ConversionRow::rawCorrectCount));
        return sorted;
    }

    private static void requireAdminWithAny(AuthUserSession user, String... permissions) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())) {
            throw new ApiException(FORBIDDEN, "Chỉ quản trị viên mới có quyền quản lý cấu hình TOEIC.");
        }
        for (String perm : permissions) {
            if (user.permissions().contains(perm)) return;
        }
        throw new ApiException(FORBIDDEN, "Tài khoản không có quyền thao tác cấu hình bảng quy đổi TOEIC.");
    }
}
