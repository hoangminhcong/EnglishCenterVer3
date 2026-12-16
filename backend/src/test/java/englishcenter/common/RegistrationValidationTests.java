package englishcenter.common;

import englishcenter.modules.iam.dto.RegisterStudentRequest;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RegistrationValidationTests {

    @Test
    void usesOpenApiLengthsAndAllowsPasswordsWithoutExtraCompositionRules() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            var input = new RegisterStudentRequest("An", "an!", "an@example.vn", "123456789", "abcdefgh");
            assertThat(validator.validate(input)).isEmpty();
            assertThat(input.toString()).doesNotContain(input.password());

            var invalid = new RegisterStudentRequest("A", "a".repeat(81), "invalid", "12345678", "😀".repeat(7));
            assertThat(validator.validate(invalid))
                    .extracting(issue -> issue.getPropertyPath().toString())
                    .containsExactlyInAnyOrder("fullName", "username", "email", "phone", "password");
        }
    }
}
