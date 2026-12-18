package englishcenter.modules.iam.service;

import java.util.UUID;

import englishcenter.common.normalization.ContactNormalizer;
import englishcenter.modules.iam.repository.AccountRepository;
import englishcenter.modules.iam.repository.AccountRepository.StudentAccount;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class StudentLinkService {
    private final AccountRepository accounts;

    public StudentLinkService(AccountRepository accounts) {
        this.accounts = accounts;
    }

    public record StudentLink(UUID studentId, UUID clientStudentId, String username) {}

    public StudentLink resolve(UUID linkedId, String phone, String email, String fullName, boolean lock) {
        if (linkedId != null) {
            // Không tự đổi chủ một ghi danh đã liên kết khi Sale sửa thông tin liên hệ.
            return accounts.linkedStudent(linkedId, lock)
                    .map(StudentLinkService::link).orElse(new StudentLink(linkedId, null, null));
        }
        if (email != null && !email.isBlank()) {
            var emailMatches = accounts.studentCandidates(email.strip(), "", lock);
            if (emailMatches.size() == 1) return link(emailMatches.getFirst());
        }
        if (phone != null && !phone.isBlank()) {
            String number = ContactNormalizer.vietnamesePhone(phone);
            var matches = accounts.studentCandidates("", fullName == null ? "" : fullName, lock).stream()
                    .filter(a -> number.equals(ContactNormalizer.vietnamesePhone(a.phone()))).limit(2).toList();
            if (matches.size() == 1) return link(matches.getFirst());
        }
        return new StudentLink(null, null, null);
    }

    private static StudentLink link(StudentAccount account) {
        return new StudentLink(account.studentId(), account.studentId(), account.username());
    }
}
