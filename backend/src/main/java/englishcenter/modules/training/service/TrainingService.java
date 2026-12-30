package englishcenter.modules.training.service;

import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.repository.TrainingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Anh Đoàn] Phase 07 · Giám sát đào tạo Admin (#89–90), danh sách lớp mở (#91) và tra cứu lớp cho luồng ghi danh Sale.
@Service
@Transactional(readOnly = true)
public class TrainingService {
    private final TrainingRepository training;

    public TrainingService(TrainingRepository training) {
        this.training = training;
    }

    // [#89 | Anh Đoàn] Admin xem giám sát thực tế các lớp đang đào tạo (sĩ số, tiến độ, chuyên cần).
    public List<CenterClass> supervision(AuthUserSession user, SupervisionFilter filter) {
        requireAdmin(user);
        return training.supervision(filter);
    }

    // [#90 | Anh Đoàn] Admin xem danh sách lịch khai giảng công khai đang mở tuyển sinh.
    public List<PublicSchedule> publicSchedules(AuthUserSession user) {
        requireAdmin(user);
        return training.publicSchedules();
    }

    private void requireAdmin(AuthUserSession user) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())
                || !user.permissions().contains("training.view")) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền giám sát đào tạo.");
        }
    }

    // [#91 | Anh Đoàn · dùng chung cho Sale (Công)] Lấy danh sách lớp đang mở kèm sĩ số/chỗ trống cho Admin và Sale.
    public List<CenterClass> classes(AuthUserSession user, ClassFilter filter) {
        boolean admin = "ADMIN".equals(user.role()) && "ALL".equals(user.scopeType())
                && user.permissions().contains("training.view");
        boolean sales = "SALES".equals(user.role()) && user.permissions().contains("sales.courses.view");
        if (!"STAFF".equals(user.portalType()) || !(admin || sales)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền xem danh sách lớp.");
        }
        return training.classes(filter);
    }

    // [Dùng bởi #104–106 (Sale) | Anh Đoàn] Tra cứu (và khóa dòng nếu lock=true) thông tin lớp đích để kiểm tra điều kiện ghi danh.
    public RegistrationClass registrationClass(UUID id, boolean lock) {
        return training.registrationClass(id, lock)
                .orElseThrow(() -> new ApiException(BAD_REQUEST, "Không tìm thấy lớp đã chọn."));
    }
}
