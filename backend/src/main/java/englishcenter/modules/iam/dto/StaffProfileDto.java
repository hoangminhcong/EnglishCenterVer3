package englishcenter.modules.iam.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record StaffProfileDto(UUID userId, UUID employeeId, String employeeCode,
        String username, String email, String fullName, String phone, String role, String scopeType,
        List<String> permissions, int version, Instant createdAt, Instant lastLoginAt, String defaultLandingRoute) {}
