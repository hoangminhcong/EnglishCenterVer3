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
        var publicJson = List.of("login", "register", "verify-registration", "first-login-password",
                        "forgot-password", "reset-password")
                .stream().map(name -> paths.matcher(HttpMethod.POST, "/auth/" + name)).toList();
        var consultation = paths.matcher(HttpMethod.POST, "/public/consultations");
        var website = List.of("/center-info", "/site-media", "/branches", "/courses", "/courses/{slug}", "/schedules",
                        "/schedules/references", "/course-prices", "/achievements", "/news", "/news/{id}", "/media/{id}").stream()
                .map(path -> paths.matcher(HttpMethod.GET, "/public" + path)).toArray(RequestMatcher[]::new);
        RequestMatcher form = request -> request.getContentType() != null
                && request.getContentType().split(";", 2)[0].trim().equalsIgnoreCase(MediaType.APPLICATION_JSON_VALUE)
                && (consultation.matches(request) || publicJson.stream().anyMatch(path -> path.matches(request)));
        var change = paths.matcher(HttpMethod.POST, "/auth/change-password");
        var patch = paths.matcher(HttpMethod.PATCH, "/auth/me/profile");
        var users = paths.matcher("/staff/users/**");
        var courses = paths.matcher("/staff/courses/**");
        var combos = paths.matcher("/staff/course-combos/**");
        var accounting = paths.matcher("/staff/accounting/**");
        var promotions = paths.matcher("/staff/promotions/**");
        var sales = paths.matcher("/staff/sales/**");
        var options = paths.matcher(HttpMethod.GET, "/registration-options");
        var training = paths.matcher(HttpMethod.GET, "/staff/training/**");
        var academicClasses = paths.matcher("/staff/academic/classes/**");
        var academicStudents = paths.matcher(HttpMethod.GET, "/staff/academic/students");
        var academicQueue = paths.matcher("/staff/academic/placement-queue/**");
        var academicHold = paths.matcher(HttpMethod.POST, "/staff/academic/student-requests/{id}/status");
        var academicPreview = paths.matcher(HttpMethod.POST, "/staff/academic/placement-preview");
        var academicConfirm = paths.matcher(HttpMethod.POST, "/staff/academic/placement-confirm");
        var academicTransfers = paths.matcher(HttpMethod.POST, "/staff/academic/class-transfers");
        var syllabi = paths.matcher(HttpMethod.GET, "/staff/academic/course-syllabi");
        var lessons = paths.matcher("/staff/academic/courses/{courseId}/sessions/**");
        var teacherDashboard = paths.matcher(HttpMethod.GET, "/staff/teacher/dashboard");
        var assigned = paths.matcher(HttpMethod.GET, "/staff/teacher/classes");
        var classProgress = paths.matcher(HttpMethod.GET, "/staff/teacher/class-progress");
        var plans = paths.matcher(HttpMethod.GET, "/staff/teacher/teaching-plans");
        var teacherSchedule = paths.matcher(HttpMethod.GET, "/staff/teacher/schedule");
        var applications = paths.matcher(HttpMethod.POST, "/staff/teacher/teaching-requests");
        var teacherAttendance = paths.matcher("/staff/teacher/attendance/**");
        var teacherAssignments = paths.matcher("/staff/teacher/assignments/**");
        var teacherGrades = paths.matcher("/staff/teacher/grades/**");
        var cms = paths.matcher("/staff/cms/**");
        var upload = paths.matcher(HttpMethod.POST, "/staff/media/upload");
        var toeicConversions = paths.matcher("/staff/config/toeic/conversions/**");
        var toeicAuthoring = paths.matcher("/staff/learning/tests/**");
        var adminDashboard = paths.matcher(HttpMethod.GET, "/staff/dashboard/overview");
        var adminReports = paths.matcher(HttpMethod.GET, "/staff/reports/summary");
        var studentSubmit = paths.matcher(HttpMethod.POST, "/assignments/{id}/submissions");
        var studentRequest = paths.matcher(HttpMethod.POST, "/support-requests");
        var studentTests = paths.matcher(HttpMethod.GET, "/public/tests/**");
        var studentAttempts = paths.matcher("/public/test-attempts/**");
        var studentHistory = paths.matcher(HttpMethod.GET, "/public/test-history/**");
        var studentVocabulary = paths.matcher("/students/me/vocabulary/**");
        AuthenticationEntryPoint unauthorized = (request, response, failure) -> {
            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
            writeError(response, mapper, HttpStatus.UNAUTHORIZED);
        };
        return http
                .csrf(csrf -> csrf.ignoringRequestMatchers(cookieAction, form, change, patch, users, cms, upload,
                        courses, combos, promotions, sales, accounting, academicClasses, academicQueue, academicHold, academicPreview,
                        academicConfirm, academicTransfers, lessons, applications, teacherAttendance,
                        teacherAssignments, teacherGrades, toeicConversions, toeicAuthoring, studentSubmit,
                        studentRequest, studentAttempts, studentVocabulary))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(cache -> cache.disable())
                .logout(config -> config.disable())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(unauthorized)
                        .accessDeniedHandler((request, response, failure) ->
                                writeError(response, mapper, HttpStatus.FORBIDDEN)))
                // Xác thực Bearer JWT trên mỗi request:
                // 1. Giải mã & kiểm tra chữ ký HS256, issuer và thời hạn token.
                // 2. Đọc sid (sessionId), sub (userId), portal rồi truy vấn DB (sessions.authenticated) để đảm bảo phiên còn sống.
                // 3. Gắn authority PORTAL_CLIENT (học viên) hoặc PORTAL_STAFF (nhân sự) vào SecurityContext.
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
                        .requestMatchers(website).permitAll()
                        // Các API chỉ dành cho học viên đã đăng nhập cổng CLIENT.
                        .requestMatchers(paths.matcher(HttpMethod.GET, "/students/me/portal-overview"),
                                studentSubmit, studentRequest, studentTests, studentAttempts, studentHistory,
                                studentVocabulary)
                        .hasAuthority("PORTAL_CLIENT")
                        .requestMatchers(paths.matcher(HttpMethod.GET, "/auth/me"), change).authenticated()
                        .requestMatchers(paths.matcher(HttpMethod.GET, "/auth/me/profile"), patch,
                                paths.matcher(HttpMethod.GET, "/staff/roles"), users, cms, upload, courses, combos,
                                promotions, sales, accounting, options, training, academicClasses, academicStudents, academicQueue,
                                academicHold, academicPreview, academicConfirm, academicTransfers, syllabi, lessons,
                                teacherDashboard, assigned, classProgress, plans, teacherSchedule, applications, teacherAttendance,
                                teacherAssignments, teacherGrades, toeicConversions, toeicAuthoring, adminDashboard,
                                adminReports)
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
