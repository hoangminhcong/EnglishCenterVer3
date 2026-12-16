package englishcenter.common.response;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.http.HttpStatusCode;

public record ErrorResponse(int statusCode, String code, String message,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) List<FieldIssue> details) {

    public static ErrorResponse of(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> new ErrorResponse(400, "BAD_REQUEST", "Yêu cầu không hợp lệ.", List.of());
            case 401 -> new ErrorResponse(401, "UNAUTHORIZED", "Vui lòng đăng nhập lại.", List.of());
            case 403 -> new ErrorResponse(403, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này.", List.of());
            case 404 -> new ErrorResponse(404, "NOT_FOUND", "Không tìm thấy tài nguyên yêu cầu.", List.of());
            case 405 -> new ErrorResponse(405, "METHOD_NOT_ALLOWED", "Phương thức HTTP không được hỗ trợ.", List.of());
            case 409 -> new ErrorResponse(409, "CONFLICT", "Dữ liệu đã thay đổi hoặc bị trùng.", List.of());
            case 413 -> new ErrorResponse(413, "PAYLOAD_TOO_LARGE", "Dữ liệu gửi lên quá lớn.", List.of());
            case 415 -> new ErrorResponse(415, "UNSUPPORTED_MEDIA_TYPE", "Định dạng dữ liệu không được hỗ trợ.", List.of());
            case 503 -> new ErrorResponse(503, "SERVICE_UNAVAILABLE", "Dịch vụ chưa sẵn sàng. Vui lòng thử lại sau.", List.of());
            default -> status.is5xxServerError()
                    ? new ErrorResponse(status.value(), "INTERNAL_ERROR", "Hệ thống gặp lỗi. Vui lòng thử lại sau.", List.of())
                    : new ErrorResponse(status.value(), "REQUEST_ERROR", "Không thể xử lý yêu cầu.", List.of());
        };
    }

    public static ErrorResponse validation(List<FieldIssue> issues) {
        return new ErrorResponse(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", List.copyOf(issues));
    }
}
