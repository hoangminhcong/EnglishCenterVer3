package englishcenter.security.config;

import java.io.IOException;
import java.time.Clock;
import java.util.List;
import java.util.UUID;

import englishcenter.common.response.ErrorResponse;
import englishcenter.modules.iam.repository.AuthSessionRepository;
import englishcenter.security.authentication.SessionPrincipal;
import englishcenter.security.jwt.AccessTokenIssuer;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import java.util.Map;
import static java.nio.charset.StandardCharsets.UTF_8;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import tools.jackson.databind.ObjectMapper;

@Configuration(proxyBeanMethods = false)
class SecurityConfig {
    @Bean
    PasswordEncoder passwordEncoder() {
        var bcrypt = new BCryptPasswordEncoder();
        var pbkdf2 = Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
        var encoders = new DelegatingPasswordEncoder("bcrypt", Map.of("bcrypt", bcrypt, "pbkdf2", pbkdf2));
        encoders.setDefaultPasswordEncoderForMatches(bcrypt);
        return new PasswordEncoder() {
            @Override public String encode(CharSequence raw) {
                // BCrypt accepts at most 72 bytes, while the contract permits longer Unicode passwords.
                return raw.toString().getBytes(UTF_8).length > 72 ? "{pbkdf2}" + pbkdf2.encode(raw) : encoders.encode(raw);
            }

            @Override public boolean matches(CharSequence raw, String encoded) {
                if (!encoded.startsWith("{pbkdf2}") && raw.toString().getBytes(UTF_8).length > 72) return false;
                return encoders.matches(raw, encoded);
            }
        };
    }

    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http, ObjectMapper mapper, AccessTokenIssuer tokens,
                                    AuthSessionRepository sessions, Clock clock) {
        var paths = PathPatternRequestMatcher.withDefaults();
        var refresh = paths.matcher(HttpMethod.POST, "/auth/refresh");
        var logout = paths.matcher(HttpMethod.POST, "/auth/logout");
        // CORS preflight protects the two cookie-based operations. Other writes require JSON or a bearer token.
        RequestMatcher cookieAction = request -> (refresh.matches(request) || logout.matches(request))
                && ("CLIENT".equals(request.getHeader("X-Portal")) || "STAFF".equals(request.getHeader("X-Portal")));
        var publicJson = List.of("login", "register", "first-login-password", "forgot-password", "reset-password")
                .stream().map(name -> paths.matcher(HttpMethod.POST, "/auth/" + name)).toList();
        RequestMatcher form = request -> request.getContentType() != null
                && request.getContentType().split(";", 2)[0].trim().equalsIgnoreCase(MediaType.APPLICATION_JSON_VALUE)
                && publicJson.stream().anyMatch(path -> path.matches(request));
        var change = paths.matcher(HttpMethod.POST, "/auth/change-password");
        var patch = paths.matcher(HttpMethod.PATCH, "/auth/me/profile");
        var users = paths.matcher("/staff/users/**");
        var cms = paths.matcher("/staff/cms/**");
        var upload = paths.matcher(HttpMethod.POST, "/staff/media/upload");
        AuthenticationEntryPoint unauthorized = (request, response, failure) -> {
            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
            writeError(response, mapper, HttpStatus.UNAUTHORIZED);
        };
        return http
                .csrf(csrf -> csrf.ignoringRequestMatchers(cookieAction, form, change, patch, users, cms, upload))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(cache -> cache.disable())
                .logout(config -> config.disable())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(unauthorized)
                        .accessDeniedHandler((request, response, failure) ->
                                writeError(response, mapper, HttpStatus.FORBIDDEN)))
                .oauth2ResourceServer(resource -> resource.authenticationEntryPoint(unauthorized)
                        .jwt(jwt -> jwt.decoder(tokens.decoder()).jwtAuthenticationConverter(token -> {
                            UUID id = UUID.fromString(token.getClaimAsString("sid"));
                            var user = sessions.authenticated(id, UUID.fromString(token.getSubject()),
                                    token.getClaimAsString("portal"), clock.instant())
                                    .orElseThrow(() -> new InvalidBearerTokenException("Inactive session"));
                            var principal = new SessionPrincipal(id, user);
                            return UsernamePasswordAuthenticationToken.authenticated(principal, null,
                                    List.of(new SimpleGrantedAuthority("PORTAL_" + user.portalType())));
                        })))
                .authorizeHttpRequests(routes -> routes.requestMatchers(cookieAction, form).permitAll()
                        .requestMatchers(paths.matcher(HttpMethod.GET, "/auth/me"), change).authenticated()
                        .requestMatchers(paths.matcher(HttpMethod.GET, "/auth/me/profile"), patch,
                                paths.matcher(HttpMethod.GET, "/staff/roles"), users, cms, upload)
                        .hasAuthority("PORTAL_STAFF").anyRequest().denyAll())
                .build();
    }

    private static void writeError(HttpServletResponse response, ObjectMapper mapper, HttpStatus status)
            throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        mapper.writeValue(response.getOutputStream(), ErrorResponse.of(status));
    }
}
