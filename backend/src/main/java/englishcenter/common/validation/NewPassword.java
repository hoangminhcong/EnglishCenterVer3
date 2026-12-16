package englishcenter.common.validation;

import static java.lang.annotation.ElementType.*;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

import java.lang.annotation.Retention;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.ReportAsSingleViolation;
import org.hibernate.validator.constraints.CodePointLength;

/** The OpenAPI minimum for a newly chosen password. */
@Target({ FIELD, METHOD, PARAMETER, TYPE_USE, ANNOTATION_TYPE })
@Retention(RUNTIME)
@CodePointLength(min = 8)
@ReportAsSingleViolation
@Constraint(validatedBy = {})
public @interface NewPassword {

    String message() default "Mật khẩu mới phải có ít nhất 8 ký tự.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
