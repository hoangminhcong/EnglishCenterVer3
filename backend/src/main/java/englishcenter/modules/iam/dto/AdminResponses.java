package englishcenter.modules.iam.dto;

import java.util.List;
import java.util.UUID;

import englishcenter.common.pagination.PaginationMeta;

public final class AdminResponses {
    private AdminResponses() {}

    public record Permission(String code, String moduleGroup, String label) {}
    public record FixedRole(String role, String label, String shortBadge, String defaultScopeType,
            String defaultLandingRoute, String description, List<String> permissions, long accountCount) {}
    public record Matrix(List<FixedRole> roles, List<Permission> permissions) {}
    public record Option(UUID id, String name) {}
    public record Counts(long staff, long student, long teachers, long activeTeachers, long activeStaff) {}
    public record Accounts(List<ManagedUserAccountDto> items, PaginationMeta pagination, Counts counts,
                           List<Option> branches, List<Option> departments) {}

    public record Created(ManagedUserAccountDto account, String temporaryPassword) {
        @Override public String toString() { return "Created[redacted]"; }
    }

    public record PasswordReset(UUID userId, String temporaryPassword, boolean mustChangePassword) {
        @Override public String toString() { return "PasswordReset[redacted]"; }
    }
}
