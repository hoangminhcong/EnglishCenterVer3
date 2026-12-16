package englishcenter.modules.iam.dto;

import java.util.List;
import java.util.UUID;

public record AuthUserSession(UUID userId, UUID studentId, UUID employeeId, String username, String email,
        String fullName, String phone, String accountType, String portalType, String role, String scopeType,
        UUID branchId, List<String> permissions, String defaultLandingRoute, boolean mustChangePassword) {}
