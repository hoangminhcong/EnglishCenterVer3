package englishcenter.modules.iam.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import englishcenter.common.validation.NewPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import org.hibernate.validator.constraints.CodePointLength;

public record RegisterStudentRequest(
        @NotNull @CodePointLength(min = 2, max = 160) String fullName,
        @NotNull @CodePointLength(min = 3, max = 80) String username,
        @NotEmpty @Email String email,
        @NotNull @CodePointLength(min = 9, max = 20) String phone,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) @NotNull @NewPassword String password) {

    @Override
    public String toString() {
        return "RegisterStudentRequest[redacted]";
    }
}
