package englishcenter.modules.iam.dto;

import java.time.Instant;
import java.util.UUID;

public record ManagedUserAccountDto(UUID id, String username, String email, String fullName, String phone,
        String accountType, String portalType, String role, String scopeType, String employeeCode, String studentCode,
        UUID branchId, String branchName, UUID departmentId, String jobTitle, String status, boolean mustChangePassword,
        Instant lastLoginAt, int version) {}
