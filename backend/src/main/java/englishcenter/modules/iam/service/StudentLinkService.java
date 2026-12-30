package englishcenter.modules.iam.service;

import java.util.UUID;

import englishcenter.modules.iam.repository.AccountRepository;
import englishcenter.modules.iam.repository.AccountRepository.StudentAccount;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// [Phụ trách: Anh Đoàn · hỗ trợ Sale (Công)] Đối chiếu hồ sơ khách hàng (lead) với tài khoản học viên đang hoạt động theo email.
@Service
@Transactional(readOnly = true)
public class StudentLinkService {
    private final AccountRepository accounts;

    public StudentLinkService(AccountRepository accounts) {
        this.accounts = accounts;
    }

    public record StudentLink(UUID studentId, UUID clientStudentId, String username) {}

    // Tìm tài khoản học viên liên kết (giữ nguyên chủ cũ nếu đã linkedId, ngược lại đối chiếu duy nhất theo email đang hoạt động).
    public StudentLink resolve(UUID linkedId, String email, boolean lock) {
        if (linkedId != null) {
            // Không tự đổi chủ một ghi danh đã liên kết khi Sale sửa thông tin liên hệ.
            return accounts.linkedStudent(linkedId, lock)
                    .map(StudentLinkService::link).orElse(new StudentLink(linkedId, null, null));
        }
        if (email == null || email.isBlank()) return new StudentLink(null, null, null);
        var matches = accounts.studentCandidates(email.strip(), lock);
        return matches.size() == 1 ? link(matches.getFirst()) : new StudentLink(null, null, null);
    }

    private static StudentLink link(StudentAccount account) {
        return new StudentLink(account.studentId(), account.studentId(), account.username());
    }
}
