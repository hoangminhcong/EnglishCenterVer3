package englishcenter.modules.cms.service;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;

import java.util.Arrays;

import static org.springframework.http.HttpStatus.FORBIDDEN;

final class CmsAccess {
    private CmsAccess() {}

    static void requireAny(AuthUserSession user, String... permissions) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())
                || Arrays.stream(permissions).noneMatch(user.permissions()::contains)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác này.");
        }
    }
}
