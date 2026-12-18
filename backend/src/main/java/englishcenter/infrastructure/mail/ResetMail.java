package englishcenter.infrastructure.mail;

import englishcenter.common.exception.ApiException;
import jakarta.mail.MessagingException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import static java.nio.charset.StandardCharsets.UTF_8;

@Component
public class ResetMail {
    private static final Logger log = LoggerFactory.getLogger(ResetMail.class);

    public record Requested(String email, String token) {
        @Override public String toString() { return "Requested[redacted]"; }
    }

    public record VerificationRequested(String email, String fullName, String token) {
        @Override public String toString() { return "VerificationRequested[redacted]"; }
    }

    private final JavaMailSender sender;
    private final String from;
    private final String resetUrl;
    private final String verifyUrl;
    private final boolean configured;

    public ResetMail(JavaMailSender sender, @Value("${spring.mail.username}") String from,
                     @Value("${spring.mail.password}") String password,
                     @Value("${app.auth.client-url}") String clientUrl) {
        this.sender = sender;
        this.from = from;
        String base = clientUrl.replaceAll("/+$", "");
        this.resetUrl = base + "/reset-password?token=";
        this.verifyUrl = base + "/verify-email?token=";
        this.configured = !from.isBlank() && !password.isBlank();
    }

    public void requireConfigured() {
        if (!configured) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ email chưa sẵn sàng.");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void send(Requested request) {
        deliverUtf8(
                request.email(),
                "Đặt lại mật khẩu English Center",
                "Mở liên kết sau trong vòng 15 phút để đặt mật khẩu mới.\n\n"
                        + resetUrl + request.token()
                        + "\n\nNếu bạn không yêu cầu đổi mật khẩu, hãy bỏ qua email này.",
                "password reset");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void sendVerification(VerificationRequested request) {
        deliverUtf8(
                request.email(),
                "Xác nhận email kích hoạt tài khoản học viên English Center",
                "Xin chào " + request.fullName() + ",\n\n"
                        + "Email này đã được đăng ký khóa học tại English Center. "
                        + "Vui lòng bấm vào liên kết dưới đây trong vòng 15 phút để xác nhận email, "
                        + "hoàn tất tạo tài khoản và vào học ngay:\n\n"
                        + verifyUrl + request.token() + "\n\n"
                        + "Nếu bạn không thực hiện đăng ký này, vui lòng bỏ qua email.",
                "verification");
    }

    private void deliverUtf8(String to, String subject, String body, String kind) {
        try {
            var mime = sender.createMimeMessage();
            var helper = new MimeMessageHelper(mime, false, UTF_8.name());
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(body, false);
            sender.send(mime);
            log.info("Sent {} email successfully to {}", kind, to);
        } catch (MailException | MessagingException failure) {
            log.error("Failed to send {} email to {}: {}", kind, to, failure.getMessage(), failure);
        }
    }
}
