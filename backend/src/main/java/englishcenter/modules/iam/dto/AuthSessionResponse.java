package englishcenter.modules.iam.dto;

public record AuthSessionResponse(String accessToken, long expiresInSeconds, AuthUserSession user) {
    @Override
    public String toString() {
        return "AuthSessionResponse[redacted]";
    }
}
