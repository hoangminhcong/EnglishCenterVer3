package englishcenter.modules.iam.dto;

import java.time.Instant;
import java.util.UUID;

public record ManagedUserAccountDto(UUID id, String username, String email, String fullName, String phone,
        String accountType, String portalType, String role, String scopeType, String employeeCode, String studentCode,
        String status, boolean mustChangePassword, Instant lastLoginAt, int version) {}
