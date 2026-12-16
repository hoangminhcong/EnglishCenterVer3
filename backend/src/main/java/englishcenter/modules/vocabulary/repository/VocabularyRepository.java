package englishcenter.modules.vocabulary.repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.vocabulary.dto.VocabularyDtos.VocabActivityDto;
import englishcenter.modules.vocabulary.dto.VocabularyDtos.VocabPotSummaryDto;
import englishcenter.modules.vocabulary.dto.VocabularyDtos.VocabWordDto;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class VocabularyRepository {
    private final JdbcClient jdbc;

    public VocabularyRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record CourseRow(UUID id, String title, String coverImage) {}

    public record PotRow(UUID id, UUID courseId, String title, String plantDesign, int bestSpeedScore,
            int reviewWins, OffsetDateTime nextWitherAt) {}

    public record PotWithCourseRow(UUID id, UUID courseId, String title, String plantDesign, int total,
            int bloomed, int learnedSteps, int best, int reviewWins, OffsetDateTime nextWitherAt) {}

    public record WordIdentityRow(UUID id, String en, String vi, int batchIndex, int wordOrder, int level) {}

    public record WordLimits(int maxEn, int maxVi, int maxIpa, int maxPos) {}

    public record PotWordCounts(int total, int bloomed) {}

    public List<String> enrollmentStatuses(UUID studentId) {
        return jdbc.sql("""
                SELECT academic_status
                FROM enrollments
                WHERE student_id=? AND registration_status='ENROLLED'
                ORDER BY registered_at DESC, created_at DESC, id
                """).param(studentId).query(String.class).list();
    }

    public WordLimits wordColumnLimits() {
        var rows = jdbc.sql("""
                SELECT column_name, character_maximum_length
                FROM information_schema.columns
                WHERE table_schema=current_schema()
                  AND table_name='vocab_words'
                  AND column_name IN ('en', 'vi', 'ipa', 'pos')
                """).query((rs, row) -> Map.entry(
                        rs.getString("column_name"),
                        rs.getObject("character_maximum_length", Integer.class)))
                .list();
        Map<String, Integer> map = new LinkedHashMap<>();
        for (var entry : rows) {
            if (entry.getValue() != null) {
                map.put(entry.getKey(), entry.getValue());
            }
        }
        return new WordLimits(
                map.getOrDefault("en", 160),
                map.getOrDefault("vi", 240),
                map.getOrDefault("ipa", 120),
                map.getOrDefault("pos", 40));
    }

    public List<CourseRow> listCourses(UUID studentId) {
        return jdbc.sql("""
                SELECT id, title, cover_image
                FROM vocab_courses
                WHERE student_id=?
                ORDER BY display_order ASC, created_at ASC, id ASC
                """).param(studentId).query(CourseRow.class).list();
    }

    public Optional<CourseRow> findCourse(UUID courseId, UUID studentId) {
        return jdbc.sql("""
                SELECT id, title, cover_image
                FROM vocab_courses
                WHERE id=? AND student_id=?
                """).params(courseId, studentId).query(CourseRow.class).optional();
    }

    public List<PotWithCourseRow> listAllPotSummaries(UUID studentId) {
        return jdbc.sql("""
                SELECT p.id, p.vocab_course_id AS course_id, p.title, p.plant_design,
                       COUNT(w.id)::int AS total,
                       COUNT(w.id) FILTER (WHERE w.level = 6)::int AS bloomed,
                       COALESCE(SUM(w.level), 0)::int AS learned_steps,
                       p.best_speed_score AS best,
                       p.review_wins,
                       p.next_wither_at
                FROM vocab_pots p
                LEFT JOIN vocab_words w ON w.pot_id = p.id
                WHERE p.student_id=?
                GROUP BY p.id
                ORDER BY p.display_order ASC, p.created_at ASC, p.id ASC
                """).param(studentId).query(PotWithCourseRow.class).list();
    }

    public List<VocabPotSummaryDto> listPotSummariesByCourse(UUID courseId, UUID studentId) {
        return jdbc.sql("""
                SELECT p.id, p.title, p.plant_design,
                       COUNT(w.id)::int AS total,
                       COUNT(w.id) FILTER (WHERE w.level = 6)::int AS bloomed,
                       COALESCE(SUM(w.level), 0)::int AS learned_steps,
                       p.best_speed_score AS best,
                       p.review_wins,
                       p.next_wither_at
                FROM vocab_pots p
                LEFT JOIN vocab_words w ON w.pot_id = p.id
                WHERE p.vocab_course_id=? AND p.student_id=?
                GROUP BY p.id
                ORDER BY p.display_order ASC, p.created_at ASC, p.id ASC
                """).params(courseId, studentId).query(VocabPotSummaryDto.class).list();
    }

    public Optional<VocabPotSummaryDto> findPotSummary(UUID potId, UUID studentId) {
        return jdbc.sql("""
                SELECT p.id, p.title, p.plant_design,
                       COUNT(w.id)::int AS total,
                       COUNT(w.id) FILTER (WHERE w.level = 6)::int AS bloomed,
                       COALESCE(SUM(w.level), 0)::int AS learned_steps,
                       p.best_speed_score AS best,
                       p.review_wins,
                       p.next_wither_at
                FROM vocab_pots p
                LEFT JOIN vocab_words w ON w.pot_id = p.id
                WHERE p.id=? AND p.student_id=?
                GROUP BY p.id
                """).params(potId, studentId).query(VocabPotSummaryDto.class).optional();
    }

    public Optional<PotRow> findPot(UUID potId, UUID studentId) {
        return jdbc.sql("""
                SELECT id, vocab_course_id AS course_id, title, plant_design,
                       best_speed_score, review_wins, next_wither_at
                FROM vocab_pots
                WHERE id=? AND student_id=?
                """).params(potId, studentId).query(PotRow.class).optional();
    }

    public Optional<PotRow> lockPot(UUID potId, UUID studentId) {
        return jdbc.sql("""
                SELECT id, vocab_course_id AS course_id, title, plant_design,
                       best_speed_score, review_wins, next_wither_at
                FROM vocab_pots
                WHERE id=? AND student_id=?
                FOR UPDATE
                """).params(potId, studentId).query(PotRow.class).optional();
    }

    public Optional<CourseRow> lockCourse(UUID courseId, UUID studentId) {
        return jdbc.sql("""
                SELECT id, title, cover_image
                FROM vocab_courses
                WHERE id=? AND student_id=?
                FOR UPDATE
                """).params(courseId, studentId).query(CourseRow.class).optional();
    }

    public CourseRow insertCourse(UUID studentId, String title, String coverImage) {
        return jdbc.sql("""
                INSERT INTO vocab_courses(student_id, title, cover_image, display_order)
                VALUES (?, ?, ?, (SELECT COALESCE(MAX(display_order), 0) + 1 FROM vocab_courses WHERE student_id=?))
                RETURNING id, title, cover_image
                """).params(studentId, title, coverImage, studentId).query(CourseRow.class).single();
    }

    public int renameCourse(UUID courseId, UUID studentId, String title) {
        return jdbc.sql("""
                UPDATE vocab_courses
                SET title=?
                WHERE id=? AND student_id=?
                """).params(title, courseId, studentId).update();
    }

    public int deleteCourse(UUID courseId, UUID studentId) {
        return jdbc.sql("DELETE FROM vocab_courses WHERE id=? AND student_id=?")
                .params(courseId, studentId).update();
    }

    public Optional<String> findLastPlantDesign(UUID courseId, UUID studentId) {
        return jdbc.sql("""
                SELECT plant_design
                FROM vocab_pots
                WHERE vocab_course_id=? AND student_id=?
                ORDER BY display_order DESC, created_at DESC, id DESC
                LIMIT 1
                """).params(courseId, studentId).query(String.class).optional();
    }

    public UUID insertPot(UUID courseId, UUID studentId, String title, String plantDesign) {
        return jdbc.sql("""
                INSERT INTO vocab_pots(vocab_course_id, student_id, title, plant_design, display_order)
                VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(display_order), 0) + 1 FROM vocab_pots WHERE vocab_course_id=?))
                RETURNING id
                """).params(courseId, studentId, title, plantDesign, courseId).query(UUID.class).single();
    }

    public int renamePot(UUID potId, UUID studentId, String title) {
        return jdbc.sql("""
                UPDATE vocab_pots
                SET title=?
                WHERE id=? AND student_id=?
                """).params(title, potId, studentId).update();
    }

    public int deletePot(UUID potId, UUID studentId) {
        return jdbc.sql("DELETE FROM vocab_pots WHERE id=? AND student_id=?")
                .params(potId, studentId).update();
    }

    public List<VocabWordDto> listPotWords(UUID potId, UUID studentId) {
        return jdbc.sql("""
                SELECT id, pot_id, en, vi, pos, ipa, synonyms, clue, batch_index AS batch, level
                FROM vocab_words
                WHERE pot_id=? AND student_id=?
                ORDER BY batch_index ASC, word_order ASC, id ASC
                """).params(potId, studentId).query(VocabWordDto.class).list();
    }

    public List<WordIdentityRow> listPotWordIdentities(UUID potId, UUID studentId) {
        return jdbc.sql("""
                SELECT id, en, vi, batch_index, word_order, level
                FROM vocab_words
                WHERE pot_id=? AND student_id=?
                ORDER BY batch_index ASC, word_order ASC, id ASC
                """).params(potId, studentId).query(WordIdentityRow.class).list();
    }

    public int insertWordIfAbsent(UUID potId, UUID studentId, String en, String vi, String pos,
            String ipa, String synonyms, String clue, int batchIndex, int wordOrder) {
        return jdbc.sql("""
                INSERT INTO vocab_words(pot_id, student_id, en, vi, pos, ipa, synonyms, clue, batch_index, word_order, level)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
                ON CONFLICT (pot_id, LOWER(TRIM(en)), LOWER(TRIM(vi))) DO NOTHING
                """).params(potId, studentId, en, vi, pos, ipa, synonyms, clue, batchIndex, wordOrder).update();
    }

    public Optional<VocabWordDto> updateWordSynonyms(UUID wordId, UUID studentId, String synonyms) {
        return jdbc.sql("""
                UPDATE vocab_words
                SET synonyms=?
                WHERE id=? AND student_id=?
                RETURNING id, pot_id, en, vi, pos, ipa, synonyms, clue, batch_index AS batch, level
                """).params(synonyms, wordId, studentId).query(VocabWordDto.class).optional();
    }

    public List<WordIdentityRow> listBatchWords(UUID potId, UUID studentId, int batchIndex) {
        return jdbc.sql("""
                SELECT id, en, vi, batch_index, word_order, level
                FROM vocab_words
                WHERE pot_id=? AND student_id=? AND batch_index=?
                ORDER BY word_order ASC, id ASC
                """).params(potId, studentId, batchIndex).query(WordIdentityRow.class).list();
    }

    public Optional<Integer> findWordBatchIndex(UUID potId, UUID studentId, UUID wordId) {
        return jdbc.sql("""
                SELECT batch_index
                FROM vocab_words
                WHERE id=? AND pot_id=? AND student_id=?
                """).params(wordId, potId, studentId).query(Integer.class).optional();
    }

    public void raiseBatchLevel(UUID potId, UUID studentId, int batchIndex, int targetLevel) {
        jdbc.sql("""
                UPDATE vocab_words
                SET level = GREATEST(level, ?)
                WHERE pot_id=? AND student_id=? AND batch_index=?
                """).params(targetLevel, potId, studentId, batchIndex).update();
    }

    public PotWordCounts countPotWords(UUID potId, UUID studentId) {
        return jdbc.sql("""
                SELECT COUNT(*)::int AS total,
                       COUNT(*) FILTER (WHERE level = 6)::int AS bloomed
                FROM vocab_words
                WHERE pot_id=? AND student_id=?
                """).params(potId, studentId).query(PotWordCounts.class).single();
    }

    public boolean insertSpeedReviewWinIfAbsent(UUID potId, UUID studentId, String attemptId,
            int score, int answeredCount, OffsetDateTime completedAt) {
        return jdbc.sql("""
                INSERT INTO vocab_speed_review_wins(pot_id, student_id, attempt_id, score, answered_count, completed_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT (pot_id, attempt_id) DO NOTHING
                """).params(potId, studentId, attemptId, score, answeredCount, completedAt).update() == 1;
    }

    public void updatePotSpeedProgress(UUID potId, UUID studentId, int bestSpeedScore,
            int reviewWins, OffsetDateTime nextWitherAt) {
        jdbc.sql("""
                UPDATE vocab_pots
                SET best_speed_score=?, review_wins=?, next_wither_at=?
                WHERE id=? AND student_id=?
                """).params(bestSpeedScore, reviewWins, nextWitherAt, potId, studentId).update();
    }

    public void updatePotNextWitherAt(UUID potId, UUID studentId, OffsetDateTime nextWitherAt) {
        jdbc.sql("""
                UPDATE vocab_pots
                SET next_wither_at=?
                WHERE id=? AND student_id=?
                """).params(nextWitherAt, potId, studentId).update();
    }

    public Optional<VocabActivityDto> findActivity(UUID studentId) {
        return jdbc.sql("""
                SELECT last_active_day AS day, current_streak AS streak, longest_streak
                FROM vocab_student_activity
                WHERE student_id=?
                """).param(studentId).query(VocabActivityDto.class).optional();
    }

    public Optional<VocabActivityDto> lockActivity(UUID studentId) {
        return jdbc.sql("""
                SELECT last_active_day AS day, current_streak AS streak, longest_streak
                FROM vocab_student_activity
                WHERE student_id=?
                FOR UPDATE
                """).param(studentId).query(VocabActivityDto.class).optional();
    }

    public VocabActivityDto insertActivity(UUID studentId, LocalDate day) {
        return jdbc.sql("""
                INSERT INTO vocab_student_activity(student_id, last_active_day, current_streak, longest_streak)
                VALUES (?, ?, 1, 1)
                RETURNING last_active_day AS day, current_streak AS streak, longest_streak
                """).params(studentId, day).query(VocabActivityDto.class).single();
    }

    public VocabActivityDto updateActivity(UUID studentId, LocalDate day, int currentStreak, int longestStreak) {
        return jdbc.sql("""
                UPDATE vocab_student_activity
                SET last_active_day=?, current_streak=?, longest_streak=?
                WHERE student_id=?
                RETURNING last_active_day AS day, current_streak AS streak, longest_streak
                """).params(day, currentStreak, longestStreak, studentId).query(VocabActivityDto.class).single();
    }
}
