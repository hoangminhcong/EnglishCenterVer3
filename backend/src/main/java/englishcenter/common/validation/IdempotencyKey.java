package englishcenter.common.validation;

import static java.lang.annotation.ElementType.*;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

import java.lang.annotation.Retention;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.ReportAsSingleViolation;
import jakarta.validation.constraints.Size;

/** Apply to the optional Idempotency-Key header on registration and placement requests. */
@Target({ FIELD, METHOD, PARAMETER, TYPE_USE, ANNOTATION_TYPE })
@Retention(RUNTIME)
@Size(min = 8, max = 120)
@ReportAsSingleViolation
@Constraint(validatedBy = {})
public @interface IdempotencyKey {

    String message() default "Idempotency-Key phải có từ 8 đến 120 ký tự.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
