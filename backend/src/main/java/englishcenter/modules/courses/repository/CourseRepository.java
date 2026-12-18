package englishcenter.modules.courses.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;

import englishcenter.modules.courses.dto.CourseDetails;
import englishcenter.modules.courses.dto.CourseDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
public class CourseRepository {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public CourseRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public List<CourseRecord> list(CourseStatus status) {
        return list(status, false);
    }

    public List<CourseRecord> list(CourseStatus status, boolean withDetails) {
        String filter = status == null ? "" : " WHERE status = :status";
        var query = jdbc.sql("SELECT * FROM courses" + filter + " ORDER BY display_order, name, id");
        if (status != null) query.param("status", status.name());
        return query.query((rs, row) -> course(rs, withDetails)).list();
    }

    public Optional<CourseRecord> activeCourse(String slug) {
        return jdbc.sql("SELECT * FROM courses WHERE status='ACTIVE' AND slug=?")
                .param(slug).query((rs, row) -> course(rs, true)).optional();
    }

    public List<CourseRecord> offerCourses(UUID id, boolean combo, boolean lock) {
        String sql = "SELECT c.* FROM courses c";
        if (combo) {
            sql += " JOIN course_combo_items i ON i.course_id=c.id WHERE i.combo_id=? ORDER BY i.step_order";
        } else {
            sql += " WHERE c.id=?";
        }
        return jdbc.sql(sql + (lock ? " FOR SHARE OF c" : "")).param(id).query((rs, row) -> course(rs, false)).list();
    }

    public Optional<ComboHeader> offerCombo(UUID id, boolean lock) {
        return jdbc.sql("SELECT * FROM course_combos WHERE id=?" + (lock ? " FOR SHARE" : ""))
                .param(id).query((rs, row) -> header(rs)).optional();
    }

    public Optional<Integer> lockVersion(UUID id) {
        return jdbc.sql("SELECT version FROM courses WHERE id = ? FOR UPDATE")
                .param(id).query(Integer.class).optional();
    }

    public CourseRecord save(UUID id, UpsertCourseRequest input, String thumbnail, boolean create) {
        String sql = create ? """
                INSERT INTO courses (id, code, slug, name, schedule_title, schedule_subtitle, target_score_label,
                    min_entry_score, passing_score, level_label, duration_label, sessions_count, listed_tuition_vnd,
                    short_description, description, highlights, thumbnail_url, status, is_featured, display_order, details)
                VALUES (:id, :code, :slug, :name, :title, :subtitle, :target, :entry, :passing, :level, :duration,
                    :sessions, :tuition, :shortDesc, :description, CAST(:highlights AS jsonb), :thumbnail,
                    :status, :featured, :displayOrder, CAST(:details AS jsonb))
                """ : """
                UPDATE courses SET code = :code, slug = :slug, name = :name, schedule_title = :title,
                    schedule_subtitle = :subtitle, target_score_label = :target, min_entry_score = :entry,
                    passing_score = :passing, level_label = :level, duration_label = :duration,
                    sessions_count = :sessions, listed_tuition_vnd = :tuition, short_description = :shortDesc,
                    description = :description, highlights = CAST(:highlights AS jsonb), thumbnail_url = :thumbnail,
                    details = COALESCE(CAST(:details AS jsonb), details),
                    status = :status, is_featured = :featured, display_order = :displayOrder, version = version + 1
                WHERE id = :id
                """;
        jdbc.sql(sql).param("id", id).param("code", input.code()).param("slug", input.slug())
                .param("name", input.name()).param("title", input.scheduleTitle()).param("subtitle", input.scheduleSubtitle())
                .param("target", input.targetScoreLabel()).param("entry", input.minEntryScore())
                .param("passing", input.passingScore()).param("level", input.levelLabel())
                .param("duration", input.durationLabel()).param("sessions", input.sessionsCount())
                .param("tuition", input.listedTuitionVnd()).param("shortDesc", input.shortDescription())
                .param("description", input.description()).param("highlights", json.writeValueAsString(input.highlights()))
                .param("details", input.details() == null ? null : json.writeValueAsString(input.details()))
                .param("thumbnail", thumbnail).param("status", input.status().name())
                .param("featured", input.isFeatured()).param("displayOrder", input.displayOrder()).update();
        return jdbc.sql("SELECT * FROM courses WHERE id = ?").param(id).query((rs, row) -> course(rs, true)).single();
    }

    private CourseRecord course(ResultSet rs, boolean withDetails) throws SQLException {
        String details = withDetails ? rs.getString("details") : null;
        return new CourseRecord(rs.getObject("id", UUID.class), rs.getString("code"), rs.getString("slug"),
                rs.getString("name"), rs.getString("schedule_title"), rs.getString("schedule_subtitle"),
                rs.getString("target_score_label"), rs.getObject("min_entry_score", Integer.class),
                rs.getObject("passing_score", Integer.class), rs.getString("level_label"), rs.getString("duration_label"),
                rs.getInt("sessions_count"), rs.getLong("listed_tuition_vnd"), rs.getString("short_description"),
                rs.getString("description"), json.readValue(rs.getString("highlights"), new TypeReference<List<String>>() {}),
                rs.getString("thumbnail_url"), CourseStatus.valueOf(rs.getString("status")), rs.getBoolean("is_featured"),
                rs.getInt("display_order"), rs.getInt("version"),
                details == null ? null : json.readValue(details, CourseDetails.class));
    }

    public int countCourses(List<UUID> ids) {
        return jdbc.sql("SELECT COUNT(*) FROM courses WHERE id IN (:ids)")
                .param("ids", ids).query(Integer.class).single();
    }

    public record ComboHeader(UUID id, String code, String name, long priceVnd, CourseStatus status, int version) {
        public CourseComboRecord withCourses(List<UUID> ids) {
            return new CourseComboRecord(id, code, name, List.copyOf(ids), ids.getFirst(), priceVnd, status, version);
        }
    }

    public List<CourseComboRecord> combos() {
        return jdbc.sql("""
                SELECT c.*, i.course_id FROM course_combos c
                JOIN course_combo_items i ON i.combo_id = c.id
                ORDER BY c.created_at DESC, c.id, i.step_order
                """).query(rs -> {
            Map<ComboHeader, List<UUID>> routes = new LinkedHashMap<>();
            while (rs.next()) {
                routes.computeIfAbsent(header(rs), key -> new ArrayList<>()).add(rs.getObject("course_id", UUID.class));
            }
            return routes.entrySet().stream().map(entry -> entry.getKey().withCourses(entry.getValue())).toList();
        });
    }

    private ComboHeader header(ResultSet rs) throws SQLException {
        return new ComboHeader(rs.getObject("id", UUID.class), rs.getString("code"), rs.getString("name"),
                rs.getLong("price_vnd"), CourseStatus.valueOf(rs.getString("status")), rs.getInt("version"));
    }

    public Optional<ComboHeader> lockCombo(UUID id) {
        return jdbc.sql("SELECT * FROM course_combos WHERE id = ? FOR UPDATE")
                .param(id).query((rs, row) -> header(rs)).optional();
    }

    public void saveCombo(ComboHeader combo, List<UUID> courseIds, boolean create) {
        if (create) {
            jdbc.sql("INSERT INTO course_combos (id, code, name, price_vnd, status) VALUES (?, ?, ?, ?, ?)")
                    .params(combo.id(), combo.code(), combo.name(), combo.priceVnd(), combo.status().name()).update();
        } else {
            jdbc.sql("""
                    UPDATE course_combos SET code = ?, name = ?, price_vnd = ?, status = ?, version = ? WHERE id = ?
                    """).params(combo.code(), combo.name(), combo.priceVnd(), combo.status().name(),
                    combo.version(), combo.id()).update();
            List<UUID> current = jdbc.sql("SELECT course_id FROM course_combo_items WHERE combo_id = ? ORDER BY step_order")
                    .param(combo.id()).query(UUID.class).list();
            if (current.equals(courseIds)) return;
            jdbc.sql("DELETE FROM course_combo_items WHERE combo_id = ?").param(combo.id()).update();
        }
        for (int index = 0; index < courseIds.size(); index++) {
            jdbc.sql("INSERT INTO course_combo_items (combo_id, course_id, step_order) VALUES (?, ?, ?)")
                    .params(combo.id(), courseIds.get(index), index + 1).update();
        }
    }
}
