package englishcenter.modules.cms.service;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;

import java.util.Arrays;

import static org.springframework.http.HttpStatus.FORBIDDEN;

// [Phụ trách: Anh Đoàn] Phase 03 · Tiện ích kiểm tra quyền Admin (STAFF/ADMIN/ALL) cho các thao tác CMS và Media.
final class CmsAccess {
    private CmsAccess() {}

    static void requireAny(AuthUserSession user, String... permissions) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())
                || Arrays.stream(permissions).noneMatch(user.permissions()::contains)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác này.");
        }
    }
}
