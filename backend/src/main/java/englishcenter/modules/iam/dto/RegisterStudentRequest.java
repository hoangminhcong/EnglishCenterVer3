package englishcenter.modules.iam.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import englishcenter.common.validation.NewPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotBlank;
import org.hibernate.validator.constraints.CodePointLength;

public record RegisterStudentRequest(
        @NotBlank @CodePointLength(min = 2, max = 160) String fullName,
        @NotBlank @CodePointLength(min = 3, max = 80) String username,
        @NotEmpty @Email @CodePointLength(max = 160, message = "Email tối đa 160 ký tự.") String email,
        @NotBlank @CodePointLength(min = 9, max = 20) String phone,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) @NotBlank @NewPassword String password) {

    public RegisterStudentRequest {
        if (fullName != null) fullName = fullName.strip();
        if (username != null) username = username.strip();
        if (email != null) email = email.strip();
        if (phone != null) phone = phone.strip();
    }

    @Override
    public String toString() {
        return "RegisterStudentRequest[redacted]";
    }
}
