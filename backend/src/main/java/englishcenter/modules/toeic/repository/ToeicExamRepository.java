package englishcenter.modules.toeic.repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

import englishcenter.modules.toeic.dto.ToeicExamDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
public class ToeicExamRepository {
    private static final TypeReference<List<Integer>> INT_LIST = new TypeReference<>() {};
    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {};
    private static final TypeReference<List<PartPerformanceStat>> PART_STATS_LIST = new TypeReference<>() {};

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public ToeicExamRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public record PublishedTestMeta(UUID id, String code, String slug, String title, String collectionGroup,
            String skillCategory, String difficulty, int durationMinutes, int standardTotalQuestions,
            int attemptsCount, String status, int activeVersionNumber, String thumbnailUrl,
            boolean allowPartSelection, String availableDurationOptionsJson, String sampleCheckAudioUrl,
            UUID conversionTableId, UUID testVersionId, UUID versionConversionTableId, int totalQuestions) {}

    public record AttemptRow(UUID id, UUID studentId, UUID userId, UUID testId, UUID testVersionId,
            String testSlug, String testCode, String testTitle, String practiceMode,
            String selectedPartsJson, int selectedDurationMinutes, OffsetDateTime startedAt,
            OffsetDateTime deadlineAt, OffsetDateTime timerPausedAt, OffsetDateTime submittedAt,
            String status, String introducedPartsJson, int currentPartNumber, String currentStage,
            UUID currentQuestionId, boolean listeningCompleted, boolean listeningJustCompletedNotice) {}

    public record AnswerRow(UUID questionId, UUID selectedOptionId, boolean isFlagged) {}

    public record AudioStateRow(String audioGroupKey, int partNumber, String audioUrl, String playbackStatus,
            OffsetDateTime startedAt, OffsetDateTime completedAt) {}

    public record GradingQuestion(UUID questionId, int questionNumber, int partNumber, String section,
            UUID correctOptionId, String explanation, String transcript, String translation) {}

    public record ResultRow(UUID attemptId, UUID testVersionId, UUID conversionTableId,
            boolean isFullTestScoreEligible, int actualDurationSeconds, int totalQuestions,
            int answeredCount, int correctCount, int incorrectCount, int unansweredCount,
            double accuracyPercent, int listeningCorrect, int listeningTotal, int readingCorrect,
            int readingTotal, Integer convertedListeningScore, Integer convertedReadingScore,
            Integer convertedTotalScore, String partStatsJson, String strongPartsJson,
            String improvementPartsJson) {}

    private record PartRow(UUID id, int partNumber, String partName, String section,
            boolean allowStandaloneSelection, String instructions, int displayOrder) {}

    private record GroupRow(UUID id, UUID testPartId, int partNumber, String groupTitle, String audioGroupKey,
            String passageText, String passagesJson, String audioUrl, Integer audioDurationSeconds,
            String imageUrl, String imageAlt, int displayOrder) {}

    private record QuestionRow(UUID id, UUID questionGroupId, int questionNumber, int partNumber,
            String questionText, String audioUrl, Integer audioDurationSeconds, String imageUrl,
            String imageAlt, int displayOrder) {}

    private record OptionRow(UUID id, UUID questionId, String optionLabel, String optionText, String imageUrl) {}

    private static final String PUBLISHED_META_SELECT = """
            SELECT t.id, t.code, t.slug, t.title, t.collection_group, t.skill_category, t.difficulty,
                   t.duration_minutes, t.standard_total_questions, t.attempts_count, t.status,
                   t.active_version_number, t.thumbnail_url, t.allow_part_selection,
                   t.available_duration_options::text AS available_duration_options_json,
                   t.sample_check_audio_url, t.conversion_table_id,
                   v.id AS test_version_id, v.conversion_table_id AS version_conversion_table_id,
                   v.total_questions
            FROM toeic_tests t
            JOIN toeic_test_versions v ON v.test_id=t.id AND v.version_number=t.active_version_number
            """;

    private static final String ATTEMPT_SELECT = """
            SELECT a.id, a.student_id, a.user_id, a.test_id, a.test_version_id,
                   t.slug AS test_slug, t.code AS test_code, t.title AS test_title,
                   a.practice_mode, COALESCE(array_to_json(a.selected_parts)::text, '[]') AS selected_parts_json,
                   a.selected_duration_minutes, a.started_at, a.deadline_at, a.timer_paused_at,
                   a.submitted_at, a.status,
                   COALESCE(array_to_json(a.introduced_parts)::text, '[]') AS introduced_parts_json,
                   a.current_part_number, a.current_stage, a.current_question_id,
                   a.listening_completed, a.listening_just_completed_notice
            FROM toeic_test_attempts a
            JOIN toeic_tests t ON t.id=a.test_id
            """;

    public List<PublishedTestMeta> listPublished(String collectionGroup, String q) {
        var args = new HashMap<String, Object>();
        StringBuilder where = new StringBuilder(" WHERE t.status='published' AND t.active_version_number>0");
        if (collectionGroup != null && !collectionGroup.isBlank()) {
            where.append(" AND lower(t.collection_group)=lower(:collectionGroup)");
            args.put("collectionGroup", collectionGroup.strip());
        }
        if (q != null && !q.isBlank()) {
            where.append(" AND strpos(lower(concat_ws(' ', t.title, t.code, t.collection_group)), lower(:q))>0");
            args.put("q", q.strip());
        }
        return jdbc.sql(PUBLISHED_META_SELECT + where + " ORDER BY t.updated_at DESC, t.created_at DESC")
                .params(args).query(PublishedTestMeta.class).list();
    }

    public Optional<PublishedTestMeta> findPublishedBySlug(String slug) {
        return jdbc.sql(PUBLISHED_META_SELECT + " WHERE t.slug=? AND t.status='published' AND t.active_version_number>0")
                .param(slug).query(PublishedTestMeta.class).optional();
    }

    public Optional<PublishedTestMeta> findPublishedById(UUID testId) {
        return jdbc.sql(PUBLISHED_META_SELECT + " WHERE t.id=? AND t.status='published' AND t.active_version_number>0")
                .param(testId).query(PublishedTestMeta.class).optional();
    }

    public Optional<PublishedTestMeta> findByIdAndVersion(UUID testId, UUID versionId) {
        if (versionId != null) {
            return jdbc.sql("""
                    SELECT t.id, t.code, t.slug, t.title, t.collection_group, t.skill_category, t.difficulty,
                           t.duration_minutes, t.standard_total_questions, t.attempts_count, t.status,
                           v.version_number AS active_version_number, t.thumbnail_url, t.allow_part_selection,
                           t.available_duration_options::text AS available_duration_options_json,
                           t.sample_check_audio_url, t.conversion_table_id,
                           v.id AS test_version_id, v.conversion_table_id AS version_conversion_table_id,
                           v.total_questions
                    FROM toeic_tests t
                    JOIN toeic_test_versions v ON v.test_id=t.id AND v.id=?
                    WHERE t.id=?
                    """).params(versionId, testId).query(PublishedTestMeta.class).optional();
        }
        return jdbc.sql(PUBLISHED_META_SELECT + " WHERE t.id=? AND t.active_version_number>0")
                .param(testId).query(PublishedTestMeta.class).optional();
    }

    public List<PublicTestPart> loadPublicParts(UUID testVersionId) {
        var partRows = jdbc.sql("""
                SELECT id, part_number, part_name, section, allow_standalone_selection, instructions, display_order
                FROM toeic_test_parts WHERE test_version_id=? ORDER BY part_number ASC
                """).param(testVersionId).query(PartRow.class).list();
        var groupRows = jdbc.sql("""
                SELECT id, test_part_id, part_number, group_title, audio_group_key, passage_text,
                       passages::text AS passages_json, audio_url, audio_duration_seconds,
                       image_url, image_alt, display_order
                FROM toeic_question_groups WHERE test_version_id=? ORDER BY part_number ASC, display_order ASC
                """).param(testVersionId).query(GroupRow.class).list();
        var questionRows = jdbc.sql("""
                SELECT id, question_group_id, question_number, part_number, question_text,
                       audio_url, audio_duration_seconds, image_url, image_alt, display_order
                FROM toeic_questions WHERE test_version_id=? ORDER BY question_number ASC, display_order ASC
                """).param(testVersionId).query(QuestionRow.class).list();
        var optionRows = jdbc.sql("""
                SELECT o.id, o.question_id, trim(o.option_label) AS option_label, o.option_text, o.image_url
                FROM toeic_question_options o
                JOIN toeic_questions q ON q.id=o.question_id
                WHERE q.test_version_id=?
                ORDER BY o.question_id, o.option_label ASC
                """).param(testVersionId).query(OptionRow.class).list();

        Map<UUID, List<PublicTestOption>> optionsByQ = new HashMap<>();
        for (var o : optionRows) {
            optionsByQ.computeIfAbsent(o.questionId(), k -> new ArrayList<>())
                    .add(new PublicTestOption(o.id(), o.optionLabel(), o.optionText(), o.imageUrl()));
        }

        Map<UUID, List<PublicTestQuestion>> questionsByGroup = new HashMap<>();
        for (var q : questionRows) {
            questionsByGroup.computeIfAbsent(q.questionGroupId(), k -> new ArrayList<>())
                    .add(new PublicTestQuestion(q.id(), q.questionNumber(), q.partNumber(), q.questionGroupId(),
                            q.questionText(), q.audioUrl(), q.audioDurationSeconds(), q.imageUrl(),
                            q.imageAlt(), List.copyOf(optionsByQ.getOrDefault(q.id(), List.of())),
                            q.displayOrder()));
        }

        Map<UUID, List<PublicQuestionGroup>> groupsByPart = new HashMap<>();
        for (var g : groupRows) {
            groupsByPart.computeIfAbsent(g.testPartId(), k -> new ArrayList<>())
                    .add(new PublicQuestionGroup(g.id(), g.partNumber(), g.groupTitle(), g.audioGroupKey(),
                            g.passageText(), parseStringList(g.passagesJson()), g.audioUrl(),
                            g.audioDurationSeconds(), g.imageUrl(), g.imageAlt(),
                            List.copyOf(questionsByGroup.getOrDefault(g.id(), List.of())), g.displayOrder()));
        }

        return partRows.stream().map(p -> {
            var groups = List.copyOf(groupsByPart.getOrDefault(p.id(), List.of()));
            int qCount = groups.stream().mapToInt(g -> g.questions().size()).sum();
            List<String> instructions = p.instructions() == null || p.instructions().isBlank()
                    ? List.of()
                    : List.of(p.instructions());
            return new PublicTestPart(p.id(), p.partNumber(), p.section(), p.partName(), instructions,
                    qCount, p.allowStandaloneSelection(), groups, p.displayOrder());
        }).toList();
    }

    public Optional<AttemptRow> findInProgressBySlug(UUID studentId, String testSlug) {
        return jdbc.sql(ATTEMPT_SELECT + """
                 WHERE a.student_id=? AND t.slug=? AND a.status='in_progress'
                ORDER BY a.started_at DESC LIMIT 1
                """).params(studentId, testSlug).query(AttemptRow.class).optional();
    }

    public boolean hasInProgressAttempt(UUID studentId, UUID testId) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM toeic_test_attempts
                    WHERE student_id=? AND test_id=? AND status='in_progress'
                )
                """).params(studentId, testId).query(Boolean.class).single();
    }

    public UUID insertAttempt(UUID studentId, UUID userId, UUID testId, UUID testVersionId, String practiceMode,
            List<Integer> selectedParts, int selectedDurationMinutes, OffsetDateTime startedAt,
            OffsetDateTime deadlineAt, int firstPartNumber, boolean listeningCompleted) {
        return jdbc.sql("""
                INSERT INTO toeic_test_attempts(student_id, user_id, test_id, test_version_id, practice_mode,
                    selected_parts, selected_duration_minutes, started_at, deadline_at, timer_paused_at,
                    status, introduced_parts, current_part_number, current_stage, listening_completed,
                    listening_just_completed_notice)
                VALUES (?,?,?,?,?,CAST(? AS integer[]),?,?,?,?,'in_progress','{}'::integer[],?,'part_intro',?,FALSE)
                RETURNING id
                """).params(studentId, userId, testId, testVersionId, practiceMode, toPgIntArray(selectedParts),
                selectedDurationMinutes, startedAt, deadlineAt, startedAt, firstPartNumber, listeningCompleted)
                .query(UUID.class).single();
    }

    public void insertInitialAudioState(UUID attemptId, String audioGroupKey, int partNumber, String audioUrl) {
        jdbc.sql("""
                INSERT INTO toeic_attempt_audio_states(attempt_id, audio_group_key, part_number, audio_url, playback_status)
                VALUES (?,?,?,?,'NOT_PLAYED')
                ON CONFLICT (attempt_id, audio_group_key) DO NOTHING
                """).params(attemptId, audioGroupKey, partNumber, audioUrl).update();
    }

    public Optional<AttemptRow> findAttempt(UUID attemptId, UUID studentId) {
        return jdbc.sql(ATTEMPT_SELECT + " WHERE a.id=? AND a.student_id=?")
                .params(attemptId, studentId).query(AttemptRow.class).optional();
    }

    public Optional<AttemptRow> lockAttempt(UUID attemptId, UUID studentId) {
        return jdbc.sql(ATTEMPT_SELECT + " WHERE a.id=? AND a.student_id=? FOR UPDATE OF a")
                .params(attemptId, studentId).query(AttemptRow.class).optional();
    }

    public List<AnswerRow> loadAnswers(UUID attemptId) {
        return jdbc.sql("""
                SELECT question_id, selected_option_id, is_flagged
                FROM toeic_attempt_answers WHERE attempt_id=?
                """).param(attemptId).query(AnswerRow.class).list();
    }

    public List<AudioStateRow> loadAudioStates(UUID attemptId) {
        return jdbc.sql("""
                SELECT audio_group_key, part_number, audio_url, playback_status, started_at, completed_at
                FROM toeic_attempt_audio_states WHERE attempt_id=?
                """).param(attemptId).query(AudioStateRow.class).list();
    }

    public Set<UUID> validQuestionIds(UUID testVersionId) {
        return new HashSet<>(jdbc.sql("SELECT id FROM toeic_questions WHERE test_version_id=?")
                .param(testVersionId).query(UUID.class).list());
    }

    public Map<UUID, Set<UUID>> validOptionsByQuestion(UUID testVersionId) {
        Map<UUID, Set<UUID>> map = new HashMap<>();
        jdbc.sql("""
                SELECT o.question_id, o.id AS option_id
                FROM toeic_question_options o
                JOIN toeic_questions q ON q.id=o.question_id
                WHERE q.test_version_id=?
                """).param(testVersionId).query(rs -> {
            map.computeIfAbsent(rs.getObject("question_id", UUID.class), k -> new HashSet<>())
                    .add(rs.getObject("option_id", UUID.class));
        });
        return map;
    }

    public void upsertAnswer(UUID attemptId, UUID questionId, UUID selectedOptionId) {
        jdbc.sql("""
                INSERT INTO toeic_attempt_answers(attempt_id, question_id, selected_option_id, is_flagged, answered_at)
                VALUES (?,?,?,FALSE,NOW())
                ON CONFLICT (attempt_id, question_id) DO UPDATE
                SET selected_option_id=EXCLUDED.selected_option_id, answered_at=NOW()
                """).params(attemptId, questionId, selectedOptionId).update();
    }

    public void syncFlags(UUID attemptId, Set<UUID> flaggedQuestions) {
        jdbc.sql("UPDATE toeic_attempt_answers SET is_flagged=FALSE WHERE attempt_id=? AND is_flagged=TRUE")
                .param(attemptId).update();
        for (UUID qId : flaggedQuestions) {
            jdbc.sql("""
                    INSERT INTO toeic_attempt_answers(attempt_id, question_id, selected_option_id, is_flagged, answered_at)
                    VALUES (?,?,NULL,TRUE,NOW())
                    ON CONFLICT (attempt_id, question_id) DO UPDATE SET is_flagged=TRUE
                    """).params(attemptId, qId).update();
        }
    }

    public void upsertAudioStateMonotonic(UUID attemptId, String audioGroupKey, int partNumber, String audioUrl,
            String status) {
        jdbc.sql("""
                INSERT INTO toeic_attempt_audio_states(attempt_id, audio_group_key, part_number, audio_url,
                    playback_status, started_at, completed_at)
                VALUES (?,?,?,?,?,
                    CASE WHEN ? IN ('PLAYING','COMPLETED','LOCKED') THEN NOW() ELSE NULL END,
                    CASE WHEN ? IN ('COMPLETED','LOCKED') THEN NOW() ELSE NULL END)
                ON CONFLICT (attempt_id, audio_group_key) DO UPDATE
                SET playback_status=CASE
                        WHEN toeic_attempt_audio_states.playback_status IN ('COMPLETED','LOCKED')
                            THEN toeic_attempt_audio_states.playback_status
                        WHEN toeic_attempt_audio_states.playback_status='PLAYING' AND EXCLUDED.playback_status='NOT_PLAYED'
                            THEN 'PLAYING'
                        ELSE EXCLUDED.playback_status
                    END,
                    started_at=COALESCE(toeic_attempt_audio_states.started_at, EXCLUDED.started_at),
                    completed_at=COALESCE(toeic_attempt_audio_states.completed_at, EXCLUDED.completed_at)
                """).params(attemptId, audioGroupKey, partNumber, audioUrl, status, status, status).update();
    }

    public void updateAttemptProgress(UUID attemptId, OffsetDateTime deadlineAt, OffsetDateTime timerPausedAt,
            List<Integer> introducedParts, int currentPartNumber, String currentStage, UUID currentQuestionId,
            boolean listeningCompleted, boolean listeningJustCompletedNotice) {
        jdbc.sql("""
                UPDATE toeic_test_attempts
                SET deadline_at=?, timer_paused_at=?, introduced_parts=CAST(? AS integer[]),
                    current_part_number=?, current_stage=?, current_question_id=?,
                    listening_completed=?, listening_just_completed_notice=?
                WHERE id=?
                """).params(deadlineAt, timerPausedAt, toPgIntArray(introducedParts), currentPartNumber,
                currentStage, currentQuestionId, listeningCompleted, listeningJustCompletedNotice, attemptId).update();
    }

    public void discardAttempt(UUID attemptId) {
        jdbc.sql("""
                UPDATE toeic_test_attempts
                SET status='discarded', submitted_at=NOW(), timer_paused_at=NULL
                WHERE id=?
                """).param(attemptId).update();
    }

    public List<GradingQuestion> loadGradingQuestions(UUID testVersionId) {
        return jdbc.sql("""
                SELECT q.id AS question_id, q.question_number, q.part_number, p.section,
                       k.correct_option_id, COALESCE(k.explanation,'') AS explanation,
                       COALESCE(k.transcript,'') AS transcript, COALESCE(k.translation,'') AS translation
                FROM toeic_questions q
                JOIN toeic_test_parts p ON p.id=q.test_part_id
                LEFT JOIN toeic_answer_keys k ON k.question_id=q.id
                WHERE q.test_version_id=?
                ORDER BY q.question_number ASC
                """).param(testVersionId).query(GradingQuestion.class).list();
    }

    public Optional<Integer> scaleListening(UUID conversionTableId, int rawCorrect) {
        if (conversionTableId == null) return Optional.empty();
        return jdbc.sql("""
                SELECT listening_scaled_score FROM toeic_conversion_rows
                WHERE conversion_table_id=? AND raw_correct_count=?
                """).params(conversionTableId, rawCorrect).query(Integer.class).optional();
    }

    public Optional<Integer> scaleReading(UUID conversionTableId, int rawCorrect) {
        if (conversionTableId == null) return Optional.empty();
        return jdbc.sql("""
                SELECT reading_scaled_score FROM toeic_conversion_rows
                WHERE conversion_table_id=? AND raw_correct_count=?
                """).params(conversionTableId, rawCorrect).query(Integer.class).optional();
    }

    public void markAttemptSubmitted(UUID attemptId, String finalStatus, OffsetDateTime submittedAt) {
        jdbc.sql("""
                UPDATE toeic_test_attempts
                SET status=?, submitted_at=?, timer_paused_at=NULL
                WHERE id=?
                """).params(finalStatus, submittedAt, attemptId).update();
    }

    public void incrementTestAttemptsCount(UUID testId) {
        jdbc.sql("UPDATE toeic_tests SET attempts_count=attempts_count+1 WHERE id=?").param(testId).update();
    }

    public void insertResult(UUID attemptId, UUID testVersionId, UUID conversionTableId,
            boolean isFullTestScoreEligible, int actualDurationSeconds, int totalQuestions, int answeredCount,
            int correctCount, int incorrectCount, int unansweredCount, double accuracyPercent,
            int listeningCorrect, int listeningTotal, int readingCorrect, int readingTotal,
            Integer convertedListeningScore, Integer convertedReadingScore, Integer convertedTotalScore,
            List<PartPerformanceStat> partStats, List<Integer> strongParts, List<Integer> improvementParts) {
        String partStatsJson = json.writeValueAsString(partStats);
        jdbc.sql("""
                INSERT INTO toeic_test_results(attempt_id, test_version_id, conversion_table_id,
                    is_full_test_score_eligible, actual_duration_seconds, total_questions, answered_count,
                    correct_count, incorrect_count, unanswered_count, accuracy_percent,
                    listening_correct, listening_total, reading_correct, reading_total,
                    converted_listening_score, converted_reading_score, converted_total_score,
                    part_stats, strong_parts, improvement_parts)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CAST(? AS jsonb),CAST(? AS integer[]),CAST(? AS integer[]))
                """).params(attemptId, testVersionId, conversionTableId, isFullTestScoreEligible,
                actualDurationSeconds, totalQuestions, answeredCount, correctCount, incorrectCount,
                unansweredCount, accuracyPercent, listeningCorrect, listeningTotal, readingCorrect,
                readingTotal, convertedListeningScore, convertedReadingScore, convertedTotalScore,
                partStatsJson, toPgIntArray(strongParts), toPgIntArray(improvementParts)).update();
    }

    public Optional<ResultRow> findResult(UUID attemptId) {
        return jdbc.sql("""
                SELECT attempt_id, test_version_id, conversion_table_id, is_full_test_score_eligible,
                       actual_duration_seconds, total_questions, answered_count, correct_count,
                       incorrect_count, unanswered_count, accuracy_percent::double precision AS accuracy_percent,
                       listening_correct, listening_total, reading_correct, reading_total,
                       converted_listening_score, converted_reading_score, converted_total_score,
                       part_stats::text AS part_stats_json,
                       COALESCE(array_to_json(strong_parts)::text, '[]') AS strong_parts_json,
                       COALESCE(array_to_json(improvement_parts)::text, '[]') AS improvement_parts_json
                FROM toeic_test_results WHERE attempt_id=?
                """).param(attemptId).query(ResultRow.class).optional();
    }

    public List<AttemptRow> listStudentHistoryAttempts(UUID studentId) {
        return jdbc.sql(ATTEMPT_SELECT + """
                 WHERE a.student_id=? AND a.status IN ('in_progress','submitted','expired')
                ORDER BY a.started_at ASC, a.id ASC
                """).param(studentId).query(AttemptRow.class).list();
    }

    public List<Integer> parseIntList(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return List.of();
        try {
            return json.readValue(rawJson, INT_LIST);
        } catch (RuntimeException ex) {
            return List.of();
        }
    }

    public List<PartPerformanceStat> parsePartStats(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return List.of();
        try {
            return json.readValue(rawJson, PART_STATS_LIST);
        } catch (RuntimeException ex) {
            return List.of();
        }
    }

    private List<String> parseStringList(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return List.of();
        try {
            return json.readValue(rawJson, STRING_LIST);
        } catch (RuntimeException ex) {
            return List.of();
        }
    }

    private static String toPgIntArray(Collection<Integer> values) {
        if (values == null || values.isEmpty()) return "{}";
        return "{" + values.stream().filter(Objects::nonNull).map(String::valueOf)
                .collect(Collectors.joining(",")) + "}";
    }
}
