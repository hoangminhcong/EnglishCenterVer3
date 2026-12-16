package englishcenter.common;

import java.util.Set;
import java.util.stream.Collectors;

import englishcenter.common.normalization.ContactNormalizer;
import englishcenter.common.validation.IdempotencyKey;
import englishcenter.common.validation.Slug;
import englishcenter.common.validation.VietnameseMobile;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ContactValidationTests {

    record Contact(@VietnameseMobile String phone, @Slug String slug, @IdempotencyKey String key) {}

    @Test
    void lookupAndDuplicateKeysMatchFrontendConventions() {
        assertThat(ContactNormalizer.identifierKey(" A.B@Example.COM ")).isEqualTo("a.b@example.com");
        assertThat(ContactNormalizer.vietnamesePhone("+84 (912) 345-678")).isEqualTo("0912345678");
        assertThat(ContactNormalizer.vietnamesePhone("84912345678")).isEqualTo("0912345678");
        assertThat(ContactNormalizer.vietnamesePhone(" ")).isEmpty();
        assertThat(ContactNormalizer.identifierKey(null)).isNull();
    }

    @Test
    void constraintsSupportOptionalFieldsAndIdentifyInvalidValues() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            assertThat(validator.validate(new Contact(null, null, null))).isEmpty();
            assertThat(validator.validate(new Contact("+84 912 345 678", "toeic-750", "a".repeat(120)))).isEmpty();
            assertThat(validator.validate(new Contact("0412345678", "toeic--750", "short"))
                    .stream().map(issue -> issue.getPropertyPath().toString()).collect(Collectors.toSet()))
                    .isEqualTo(Set.of("phone", "slug", "key"));
        }
    }
}
