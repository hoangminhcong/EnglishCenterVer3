package englishcenter.modules.iam.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.hibernate.validator.constraints.CodePointLength;

public final class AdminRequests {
    private AdminRequests() {}

    private static final String STAFF_ROLE = "ADMIN|SALES|ACADEMIC|TEACHER|ACCOUNTANT";

    public record Filter(@Pattern(regexp = "STAFF|STUDENT") String accountType,
                         @Pattern(regexp = STAFF_ROLE + "|STUDENT") String role,
                         @Pattern(regexp = "ACTIVE|LOCKED|DEACTIVATED") String status,
                         String q) {}

    public record Create(@NotBlank @CodePointLength(min = 2, max = 160) String fullName,
                         @NotBlank @CodePointLength(min = 3, max = 80) String username,
                         @NotBlank @Email @CodePointLength(max = 160) String email,
                         @CodePointLength(max = 32) String phone,
                         @NotNull @Pattern(regexp = STAFF_ROLE) String role) {
        public Create {
            fullName = strip(fullName);
            username = strip(username);
            email = strip(email);
        }
    }

    public record Update(@NotNull @Min(1) Integer version,
                         @CodePointLength(min = 2, max = 160) String fullName,
                         @CodePointLength(max = 32) String phone,
                         @Pattern(regexp = STAFF_ROLE) String role) {
        public Update { fullName = strip(fullName); }
    }

    public record StatusChange(@Min(1) Integer version, @CodePointLength(max = 500) String reason) {}

    private static String strip(String value) {
        return value == null ? null : value.strip();
    }
}
