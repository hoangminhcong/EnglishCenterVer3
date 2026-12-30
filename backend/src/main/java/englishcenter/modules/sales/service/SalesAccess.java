package englishcenter.modules.sales.service;

import java.util.Arrays;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Công] Phase 06 · Tiện ích kiểm tra quyền truy cập (SALES/OWN) và optimistic locking (version) dùng chung trong module sales.
final class SalesAccess {
    private SalesAccess() {}

    // Kiểm tra người gọi có đủ điều kiện truy cập API trong module sales hay không.
    // Tham số String... permissions (varargs): chỉ cần user có ÍT NHẤT 1 quyền trong danh sách truyền vào.
    static void require(AuthUserSession user, String... permissions) {
        // Phải thỏa mãn đồng thời 4 điều kiện (sai bất kỳ điều kiện nào sẽ ném lỗi 403 FORBIDDEN):
        // 1. Đăng nhập từ cổng nhân viên ("STAFF"), chặn tài khoản học viên ("CLIENT").
        // 2. Có vai trò là "SALES".
        // 3. Phạm vi dữ liệu (scopeType) cố định là "OWN" (chỉ thao tác với hồ sơ mình phụ trách).
        // 4. noneMatch(...) nghĩa là KHÔNG khớp quyền nào -> chặn. Có ít nhất 1 quyền -> cho qua.
        if (!"STAFF".equals(user.portalType()) || !"SALES".equals(user.role())
                || !"OWN".equals(user.scopeType())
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
