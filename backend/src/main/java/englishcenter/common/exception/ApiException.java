package englishcenter.common.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** A business failure with a message suitable for returning to the API caller. */
public final class ApiException extends ResponseStatusException {

    public ApiException(HttpStatus status, String message) {
        super(status, message);
        if (!status.isError()) {
            throw new IllegalArgumentException("An API exception requires an error status.");
        }
    }
}
