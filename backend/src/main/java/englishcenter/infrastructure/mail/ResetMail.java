package englishcenter.infrastructure.mail;

import englishcenter.common.exception.ApiException;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.transaction.event.TransactionalEventListener;

@Configuration(proxyBeanMethods = false)
@EnableAsync
public class ResetMail {
    public record Requested(String email, String token) {
        @Override public String toString() { return "Requested[redacted]"; }
    }

    private final JavaMailSender sender;
    private final String from;
    private final String resetUrl;
    private final boolean configured;

    public ResetMail(JavaMailSender sender, @Value("${spring.mail.username}") String from,
                     @Value("${spring.mail.password}") String password,
                     @Value("${app.auth.client-url}") String clientUrl) {
        this.sender = sender;
        this.from = from;
        this.resetUrl = clientUrl.replaceAll("/+$", "") + "/reset-password?token=";
        this.configured = !from.isBlank() && !password.isBlank();
    }

    public void requireConfigured() {
        if (!configured) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Dịch vụ email chưa sẵn sàng.");
    }

    @Async
    @TransactionalEventListener
    public void send(Requested request) {
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(request.email());
        message.setSubject("Đặt lại mật khẩu English Center");
        message.setText("Mở liên kết sau trong vòng 15 phút để đặt mật khẩu mới.\n\n"
                + resetUrl + request.token() + "\n\nNếu bạn không yêu cầu đổi mật khẩu, hãy bỏ qua email này.");
        try {
            sender.send(message);
        } catch (MailException failure) {
            LoggerFactory.getLogger(ResetMail.class).error("Password reset delivery failed ({})",
                    failure.getClass().getSimpleName());
        }
    }
}
