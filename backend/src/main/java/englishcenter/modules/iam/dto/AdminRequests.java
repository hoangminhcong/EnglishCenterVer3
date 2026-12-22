package englishcenter.modules.iam.dto;

import java.util.UUID;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.hibernate.validator.constraints.CodePointLength;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class AdminRequests {
    private AdminRequests() {}

    private static final String STAFF_ROLE = "ADMIN|SALES|ACADEMIC|TEACHER|ACCOUNTANT";
    private static final String STAFF_SCOPE = "ALL|BRANCH|TEAM|OWN";

    public record Filter(@Pattern(regexp = "STAFF|STUDENT") String accountType,
                         @Pattern(regexp = STAFF_ROLE + "|STUDENT") String role,
                         UUID branchId, @Pattern(regexp = "ACTIVE|LOCKED|DEACTIVATED") String status,
                         String q) {}

    public record Create(@NotBlank @CodePointLength(min = 2, max = 160) String fullName,
                         @NotBlank @CodePointLength(min = 3, max = 80) String username,
                         @NotBlank @Email @CodePointLength(max = 160) String email,
                         @CodePointLength(max = 32) String phone,
                         @NotNull @Pattern(regexp = STAFF_ROLE) String role,
                         UUID branchId, UUID departmentId, @Pattern(regexp = STAFF_SCOPE) String scopeType,
                         @CodePointLength(max = 120) String jobTitle) {
        public Create {
            fullName = strip(fullName);
            username = strip(username);
            email = strip(email);
        }
    }

    // A missing PATCH property keeps the current reference. Explicit null clears it.
    @JsonDeserialize(using = ReferenceReader.class)
    public record Reference(UUID id) {}

    public static final class ReferenceReader extends ValueDeserializer<Reference> {
        @Override public Reference deserialize(JsonParser parser, DeserializationContext context) {
            return new Reference(context.readValue(parser, UUID.class));
        }

        @Override public Reference getNullValue(DeserializationContext context) { return new Reference(null); }
        @Override public Reference getAbsentValue(DeserializationContext context) { return null; }
    }

    public record Update(@NotNull @Min(1) Integer version,
                         @CodePointLength(min = 2, max = 160) String fullName,
                         @CodePointLength(max = 32) String phone, @Pattern(regexp = STAFF_ROLE) String role,
                         Reference branchId, Reference departmentId, @Pattern(regexp = STAFF_SCOPE) String scopeType,
                         @CodePointLength(max = 120) String jobTitle) {
        public Update { fullName = strip(fullName); }
    }

    public record StatusChange(@Min(1) Integer version, @CodePointLength(max = 500) String reason) {}

    private static String strip(String value) {
        return value == null ? null : value.strip();
    }
}
