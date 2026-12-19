package englishcenter.common.exception;

import java.util.List;

import englishcenter.common.response.ErrorResponse;
import englishcenter.common.response.FieldIssue;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        ErrorResponse error = switch (ex) {
            case MethodArgumentNotValidException invalid ->
                    ErrorResponse.validation(ValidationIssues.from(invalid.getBindingResult()));
            case HandlerMethodValidationException invalid when !invalid.isForReturnValue() ->
                    ErrorResponse.validation(ValidationIssues.from(invalid));
            case MethodArgumentTypeMismatchException mismatch -> ErrorResponse.validation(
                    List.of(new FieldIssue(mismatch.getName(), "Giá trị không đúng kiểu dữ liệu.")));
            case HttpMessageNotReadableException ignored ->
                    new ErrorResponse(400, "BAD_REQUEST", "Nội dung yêu cầu bị thiếu hoặc sai định dạng.", List.of());
            case ApiException api when status.value() == 503 && "MAIL_UNAVAILABLE".equals(api.code()) ->
                    new ErrorResponse(503, api.code(), "Chưa gửi được email. Vui lòng thử lại sau.", List.of());
            case ApiException api when status.is4xxClientError() && api.getReason() != null ->
                    new ErrorResponse(status.value(), api.code() == null ? ErrorResponse.of(status).code() : api.code(),
                            api.getReason(), List.of());
            default -> ErrorResponse.of(status);
        };
        return super.handleExceptionInternal(ex, error, headers, status, request);
    }

    @ExceptionHandler({DuplicateKeyException.class, OptimisticLockingFailureException.class})
    ResponseEntity<ErrorResponse> conflict() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ErrorResponse.of(HttpStatus.CONFLICT));
    }

    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ErrorResponse> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(ErrorResponse.of(HttpStatus.UNAUTHORIZED));
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ErrorResponse> forbidden() {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ErrorResponse.of(HttpStatus.FORBIDDEN));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorResponse> unexpected(Exception ex) {
        // Database and binding exception messages may include account data.
        LOG.error("Unhandled {} at {}", ex.getClass().getName(), ex.getStackTrace().length == 0
                ? "unknown" : ex.getStackTrace()[0]);
        return ResponseEntity.internalServerError().body(ErrorResponse.of(HttpStatus.INTERNAL_SERVER_ERROR));
    }
}
