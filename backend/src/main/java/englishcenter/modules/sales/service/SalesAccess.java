package englishcenter.modules.sales.service;

import java.util.Arrays;
import java.util.Set;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;

import static org.springframework.http.HttpStatus.*;

final class SalesAccess {
    private SalesAccess() {}

    static void require(AuthUserSession user, String... permissions) {
        // Dù được cấp phạm vi rộng hơn, Sales chỉ được thao tác với hồ sơ mình phụ trách.
        if (!"STAFF".equals(user.portalType()) || !"SALES".equals(user.role())
                || !Set.of("OWN", "TEAM", "BRANCH", "ALL").contains(user.scopeType())
                || Arrays.stream(permissions).noneMatch(user.permissions()::contains)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác này.");
        }
    }

    static void checkVersion(Integer expected, int current) {
        if (expected == null) throw new ApiException(BAD_REQUEST, "Thiếu phiên bản hồ sơ.");
        if (expected != current) {
            throw new ApiException(CONFLICT, "Hồ sơ đã thay đổi. Vui lòng tải lại trước khi lưu.");
        }
    }
}
