package englishcenter.common.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** A business failure with a message suitable for returning to the API caller. */
public final class ApiException extends ResponseStatusException {
    private final String code;

    public ApiException(HttpStatus status, String message) {
        this(status, null, message);
    }

    public ApiException(HttpStatus status, String code, String message) {
        super(status, message);
        this.code = code;
        if (!status.isError()) {
            throw new IllegalArgumentException("An API exception requires an error status.");
        }
    }

    public String code() { return code; }
}
