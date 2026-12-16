package englishcenter.security.authentication;

import java.util.UUID;

import englishcenter.modules.iam.dto.AuthUserSession;

public record SessionPrincipal(UUID sessionId, AuthUserSession user) {}
