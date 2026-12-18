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
        return jdbc.sql("SELECT sessions_count FROM courses WHERE id=?" + (lock ? " FOR UPDATE" : ""))
                .param(courseId).query(Integer.class).optional();
    }

    public List<Lesson> lessons(UUID courseId) {
        return jdbc.sql("""
                SELECT id, course_id, session_number, title, content, activity_type, version
                FROM course_syllabus_sessions WHERE course_id=? ORDER BY session_number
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
                FROM classes c
                WHERE cs.class_id=c.id AND c.course_id=:course
                  AND c.status NOT IN ('completed', 'cancelled')
                  AND cs.syllabus_session_id=:syllabusId
                  AND cs.session_number<>:number
                """).param("course", courseId).param("syllabusId", saved.id())
                .param("number", saved.sessionNumber()).update();
        jdbc.sql("""
                UPDATE class_sessions cs
                SET syllabus_session_id=:syllabusId,
                    topic_title=:title,
                    content=:content,
                    activity_type=:activity
                FROM classes c
                WHERE cs.class_id=c.id AND c.course_id=:course
                  AND c.status NOT IN ('completed', 'cancelled')
                  AND cs.session_number=:number
                """).param("course", courseId).param("syllabusId", saved.id())
                .param("title", saved.title()).param("content", saved.content())
                .param("activity", saved.activityType()).param("number", saved.sessionNumber()).update();
    }
}
