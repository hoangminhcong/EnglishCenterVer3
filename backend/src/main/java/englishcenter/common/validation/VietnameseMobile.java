package englishcenter.common.validation;

import static java.lang.annotation.ElementType.*;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

import java.lang.annotation.Retention;
import java.lang.annotation.Target;
import java.util.regex.Pattern;

import englishcenter.common.normalization.ContactNormalizer;
import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

@Target({ FIELD, METHOD, PARAMETER, TYPE_USE, ANNOTATION_TYPE })
@Retention(RUNTIME)
@Constraint(validatedBy = VietnameseMobile.Validator.class)
public @interface VietnameseMobile {

    String message() default "Số điện thoại di động Việt Nam không hợp lệ.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};

    final class Validator implements ConstraintValidator<VietnameseMobile, String> {
        private static final Pattern MOBILE = Pattern.compile("0[35789][0-9]{8}");

        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return value == null || MOBILE.matcher(ContactNormalizer.vietnamesePhone(value)).matches();
        }
    }
}
