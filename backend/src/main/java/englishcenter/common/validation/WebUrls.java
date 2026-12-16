package englishcenter.common.validation;

import java.net.URI;

import englishcenter.common.exception.ApiException;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

public final class WebUrls {
    private WebUrls() {}

    public static String url(String raw, boolean allowLocal) {
        String value = raw == null ? "" : raw.strip();
        if (value.isEmpty()) return "";
        try {
            URI uri = URI.create(value);
            if (allowLocal && value.startsWith("/") && !value.startsWith("//")) return value;
            if (uri.getHost() != null && uri.getUserInfo() == null
                    && ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))) {
                return value;
            }
        } catch (IllegalArgumentException ignored) {
            // Không đưa URL do người dùng cung cấp vào thông báo lỗi.
        }
        throw new ApiException(BAD_REQUEST, "Đường dẫn không hợp lệ. Vui lòng kiểm tra lại URL.");
    }
}
