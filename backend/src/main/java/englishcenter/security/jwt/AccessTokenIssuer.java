package englishcenter.security.jwt;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

import javax.crypto.spec.SecretKeySpec;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Component;

@Component
public class AccessTokenIssuer {
    public static final Duration LIFETIME = Duration.ofMinutes(15);
    private final JwtEncoder encoder;
    private final JwtDecoder decoder;

    public AccessTokenIssuer(@Value("${JWT_SECRET_BASE64:}") String secret, Environment environment) {
        byte[] key;
        if (secret.isBlank() && environment.matchesProfiles("dev", "test") && !environment.matchesProfiles("prod")) {
            key = new byte[32];
            new SecureRandom().nextBytes(key);
        } else {
            key = Base64.getDecoder().decode(secret);
            if (key.length < 32) {
                throw new IllegalStateException("JWT_SECRET_BASE64 must encode at least 32 random bytes");
            }
        }
        var signingKey = new SecretKeySpec(key, "HmacSHA256");
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(signingKey));
        var verifier = NimbusJwtDecoder.withSecretKey(signingKey).macAlgorithm(MacAlgorithm.HS256).build();
        verifier.setJwtValidator(JwtValidators.createDefaultWithIssuer("english-center"));
        decoder = verifier;
    }

    public JwtDecoder decoder() { return decoder; }

    // Phát hành JWT access token (ký HS256, dùng chung cho cả CLIENT và STAFF, hạn tối đa 15 phút):
    // - sub: userId, sid: sessionId trong auth_sessions, portal: "CLIENT" | "STAFF", iss: "english-center".
    // - Token KHÔNG chứa role/permissions; mọi request đều đối chiếu lại phiên và quyền trực tiếp từ DB.
    public String issue(UUID userId, UUID sessionId, String portal, Instant now, Instant expiresAt) {
        var claims = JwtClaimsSet.builder()
                .issuer("english-center")
                .subject(userId.toString())
                .id(UUID.randomUUID().toString())
                .claim("sid", sessionId.toString())
                .claim("portal", portal)
                .issuedAt(now).expiresAt(expiresAt).build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
