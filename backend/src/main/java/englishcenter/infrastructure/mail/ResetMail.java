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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static java.nio.charset.StandardCharsets.UTF_8;

@Component
public class ResetMail {
    private static final Logger log = LoggerFactory.getLogger(ResetMail.class);

    private enum Purpose { VERIFICATION, RESET }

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
        if (!configured) throw mailUnavailable();
    }

    private static ApiException mailUnavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_UNAVAILABLE", "Dịch vụ email chưa sẵn sàng.");
    }

    public void verifyAfterCommit(String email, String token) {
        sendAfterCommit(Purpose.VERIFICATION, email, "Xác nhận đăng ký học viên English Center",
                "Bạn đã ghi danh tại English Center. Mở liên kết sau để xác nhận email và vào lớp đã đăng ký.",
                verifyUrl + token);
    }

    public void resetAfterCommit(String email, String token) {
        sendAfterCommit(Purpose.RESET, email, "Đặt lại mật khẩu English Center",
                "Mở liên kết sau để đặt mật khẩu mới cho tài khoản English Center của bạn.", resetUrl + token);
    }

    private void sendAfterCommit(Purpose purpose, String email, String subject, String instructions, String url) {
        // Only report success to the caller after SMTP accepts the message.
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                try {
                    var mime = sender.createMimeMessage();
                    var helper = new MimeMessageHelper(mime, false, UTF_8.name());
                    helper.setFrom(from);
                    helper.setTo(email);
                    helper.setSubject(subject);
                    helper.setText(instructions + "\n\n" + url
                            + "\n\nLiên kết chỉ dùng một lần trong 15 phút. "
                            + "Nếu bạn không yêu cầu, hãy bỏ qua thư này.", false);
                    sender.send(mime);
                    log.info("SMTP accepted mail purpose={}", purpose);
                } catch (MailException | MessagingException failure) {
                    // SMTP exception messages may include addresses or the full link.
                    log.error("SMTP delivery failed purpose={} error={}", purpose, failure.getClass().getSimpleName());
                    throw mailUnavailable();
                }
            }
        });
    }
}
