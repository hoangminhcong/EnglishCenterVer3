package englishcenter.common.exception;

import java.util.ArrayList;
import java.util.List;

import englishcenter.common.response.FieldIssue;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.validation.Errors;
import org.springframework.validation.FieldError;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

final class ValidationIssues {

    private ValidationIssues() {}

    static List<FieldIssue> from(Errors errors) {
        List<FieldIssue> issues = new ArrayList<>();
        for (var error : errors.getAllErrors()) {
            if (error instanceof FieldError field) {
                String message = field.isBindingFailure() ? "Giá trị không đúng kiểu dữ liệu." : message(field);
                issues.add(new FieldIssue(field.getField(), message));
            } else {
                issues.add(new FieldIssue(error.getObjectName(), message(error)));
            }
        }
        return issues;
    }

    static List<FieldIssue> from(HandlerMethodValidationException exception) {
        List<FieldIssue> issues = new ArrayList<>();
        for (var result : exception.getParameterValidationResults()) {
            if (result instanceof ParameterErrors errors) {
                issues.addAll(from(errors));
            } else {
                var parameter = result.getMethodParameter();
                var field = parameter.getParameterName();
                for (var error : result.getResolvableErrors()) {
                    issues.add(new FieldIssue(field, message(error)));
                }
            }
        }
        for (var error : exception.getCrossParameterValidationResults()) {
            issues.add(new FieldIssue("request", message(error)));
        }
        return issues;
    }

    private static String message(MessageSourceResolvable error) {
        return error.getDefaultMessage() == null ? "Giá trị không hợp lệ." : error.getDefaultMessage();
    }
}
