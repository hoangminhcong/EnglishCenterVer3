package englishcenter.modules.iam.dto;

import englishcenter.common.validation.NewPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.hibernate.validator.constraints.CodePointLength;

public final class AuthRequests {
    private AuthRequests() {}

    public record Login(@NotBlank String identifier, @NotBlank String password,
                        @Pattern(regexp = "CLIENT|STAFF", message = "Cổng đăng nhập không hợp lệ.") String portal,
                        Boolean rememberMe) {
        @Override public String toString() { return "Login[redacted]"; }
    }

    public record FirstPassword(@NotBlank String identifier, @NotBlank String temporaryPassword,
                                @NotBlank @NewPassword String newPassword) {
        @Override public String toString() { return "FirstPassword[redacted]"; }
    }

    public record ChangePassword(@NotBlank String currentPassword, @NotBlank @NewPassword String newPassword) {
        @Override public String toString() { return "ChangePassword[redacted]"; }
    }

    public record ForgotPassword(@NotBlank @Email String email) {
        public ForgotPassword {
            if (email != null) email = email.strip();
        }
        @Override public String toString() { return "ForgotPassword[redacted]"; }
    }

    public record ResetPassword(@NotBlank @Size(min = 16, message = "Liên kết không hợp lệ.") String token,
                                @NotBlank @NewPassword String newPassword) {
        @Override public String toString() { return "ResetPassword[redacted]"; }
    }

    public record VerifyRegistration(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}",
            message = "Liên kết xác nhận không hợp lệ.") String token) {
        @Override public String toString() { return "VerifyRegistration[redacted]"; }
    }

    public record UpdateProfile(@NotNull @Min(value = 1, message = "Phiên bản không hợp lệ.") Integer version,
                                @CodePointLength(min = 2, max = 160) String fullName,
                                @CodePointLength(max = 32, message = "Số điện thoại tối đa 32 ký tự.") String phone) {}
}
