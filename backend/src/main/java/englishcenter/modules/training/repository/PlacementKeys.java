package englishcenter.modules.training.repository;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.training.dto.PlacementDtos.StudentEnrollment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
public class PlacementKeys {
    private static final String ENDPOINT = "POST /staff/academic/placement-confirm";
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public PlacementKeys(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public record Replay(String hash, StudentEnrollment response) {}

    // Cùng transaction với xếp lớp. Lần gửi đồng thời chờ transaction đầu commit hoặc rollback.
    public Optional<Replay> reserve(UUID actor, String key, String hash, OffsetDateTime now) {
        int inserted = jdbc.sql("""
                INSERT INTO idempotency_keys(actor_user_id,endpoint_key,idempotency_key,request_hash,
                                             response_status,created_at,expires_at)
                VALUES (?,?,?,?,201,?,?)
                ON CONFLICT(actor_user_id,endpoint_key,idempotency_key) DO UPDATE
                SET request_hash=EXCLUDED.request_hash, response_body='{}'::jsonb, response_status=201,
                    created_at=EXCLUDED.created_at, expires_at=EXCLUDED.expires_at
                WHERE idempotency_keys.expires_at<=EXCLUDED.created_at
                """).params(actor, ENDPOINT, key, hash, now, now.plusDays(1)).update();
        if (inserted == 1) return Optional.empty();
        return jdbc.sql("""
                SELECT request_hash, response_body FROM idempotency_keys
                WHERE actor_user_id=? AND endpoint_key=? AND idempotency_key=?
                """).params(actor, ENDPOINT, key).query((rs, row) -> new Replay(rs.getString("request_hash"),
                        json.readValue(rs.getString("response_body"), StudentEnrollment.class))).optional();
    }

    public void complete(UUID actor, String key, StudentEnrollment response) {
        jdbc.sql("""
                UPDATE idempotency_keys SET response_body=CAST(? AS jsonb)
                WHERE actor_user_id=? AND endpoint_key=? AND idempotency_key=?
                """).params(json.writeValueAsString(response), actor, ENDPOINT, key).update();
    }
}
