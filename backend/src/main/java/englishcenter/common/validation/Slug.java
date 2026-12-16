package englishcenter.common.validation;

import static java.lang.annotation.ElementType.*;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

import java.lang.annotation.Retention;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.ReportAsSingleViolation;
import jakarta.validation.constraints.Pattern;

@Target({ FIELD, METHOD, PARAMETER, TYPE_USE, ANNOTATION_TYPE })
@Retention(RUNTIME)
@Pattern(regexp = "[a-z0-9]+(?:-[a-z0-9]+)*")
@ReportAsSingleViolation
@Constraint(validatedBy = {})
public @interface Slug {

    String message() default "Slug chỉ gồm chữ thường và chữ số, các nhóm cách nhau bằng dấu gạch ngang.";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
