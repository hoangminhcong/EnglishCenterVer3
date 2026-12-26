package englishcenter.modules.training.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.training.dto.TrainingDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SyllabusRepository {
    private final JdbcClient jdbc;

    public SyllabusRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Integer> sessionLimit(UUID courseId, boolean lock) {
        if (lock) {
            // Các khóa cùng tên dùng chung giáo trình, luôn khóa theo cùng thứ tự khi sửa.
            jdbc.sql("""
                    SELECT k.id FROM courses k JOIN courses source ON %s
                    WHERE source.id=? ORDER BY k.id FOR UPDATE OF k
                    """.formatted(SyllabusSql.SAME_NAME)).param(courseId).query(UUID.class).list();
        }
        return jdbc.sql("SELECT sessions_count FROM courses WHERE id=?")
                .param(courseId).query(Integer.class).optional();
    }

    public List<Lesson> lessons(UUID courseId) {
        return jdbc.sql("""
                SELECT l.id, l.course_id, l.session_number, l.title, l.content, l.activity_type, l.version
                FROM courses k CROSS JOIN LATERAL (
                """ + SyllabusSql.FOR_COURSE + """
                ) l WHERE k.id=? ORDER BY l.session_number
                """).param(courseId).query(Lesson.class).list();
    }

    public Lesson save(UUID courseId, UUID id, LessonInput input) {
        String sql = id == null ? """
                INSERT INTO course_syllabus_sessions(course_id, session_number, title, content, activity_type)
                VALUES (:course, :number, :title, :content, COALESCE(:activity,'class'))
                """ : """
                UPDATE course_syllabus_sessions SET session_number=:number, title=:title, content=:content,
                       activity_type=COALESCE(:activity,activity_type), version=version+1
                WHERE course_id=:course AND id=:id AND version=:version
                """;
        var query = jdbc.sql(sql + " RETURNING id, course_id, session_number, title, content, activity_type, version")
                .param("course", courseId).param("number", input.sessionNumber())
                .param("title", input.title().strip()).param("content", input.content().strip())
                .param("activity", input.activityType());
        if (id != null) query.param("id", id).param("version", input.version());
        return query.query(Lesson.class).single();
    }

    public void syncClassSessions(UUID courseId, Lesson saved) {
        jdbc.sql("""
                UPDATE class_sessions cs
                SET syllabus_session_id=NULL, topic_title='', content='', activity_type='class'
                FROM classes c JOIN courses k ON k.id=c.course_id JOIN courses source ON %s
                WHERE cs.class_id=c.id AND source.id=:course
                  AND c.status NOT IN ('completed', 'cancelled')
                  AND cs.syllabus_session_id=:syllabusId
                  AND cs.session_number<>:number
                """.formatted(SyllabusSql.SAME_NAME)).param("course", courseId).param("syllabusId", saved.id())
                .param("number", saved.sessionNumber()).update();
        jdbc.sql("""
                UPDATE class_sessions cs
                SET syllabus_session_id=:syllabusId,
                    topic_title=:title,
                    content=:content,
                    activity_type=:activity
                FROM classes c JOIN courses k ON k.id=c.course_id JOIN courses source ON %s
                WHERE cs.class_id=c.id AND source.id=:course AND cs.session_number<=k.sessions_count
                  AND c.status NOT IN ('completed', 'cancelled')
                  AND cs.session_number=:number
                """.formatted(SyllabusSql.SAME_NAME)).param("course", courseId).param("syllabusId", saved.id())
                .param("title", saved.title()).param("content", saved.content())
                .param("activity", saved.activityType()).param("number", saved.sessionNumber()).update();
    }
}
