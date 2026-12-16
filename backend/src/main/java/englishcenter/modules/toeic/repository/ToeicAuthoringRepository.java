package englishcenter.modules.toeic.repository;

import java.time.OffsetDateTime;
import java.util.*;

import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
public class ToeicAuthoringRepository {
    private static final TypeReference<List<Integer>> INT_LIST = new TypeReference<>() {};
    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {};

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public ToeicAuthoringRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public record TestRow(UUID id, String code, String slug, String title, String collectionGroup,
            String skillCategory, String difficulty, int durationMinutes, int standardTotalQuestions,
            boolean allowPartSelection, String availableDurationOptionsJson, String thumbnailUrl,
            String sampleCheckAudioUrl, UUID conversionTableId, String conversionTableCode,
            String status, int activeVersionNumber, int attemptsCount, int version,
            OffsetDateTime updatedAt, boolean hasWorkingDraft) {}

    public record VersionContent(List<AuthoringTestPart> parts, Map<String, AuthoringAnswerKey> answerKeys) {}

    private record DraftPayload(List<AuthoringTestPart> parts, Map<String, AuthoringAnswerKey> answerKeys) {}

    private record PartDbRow(UUID id, int partNumber, String partName, String section, boolean groupedMode,
            boolean allowStandaloneSelection, String instructions) {}

    private record GroupDbRow(UUID id, UUID testPartId, int partNumber, String groupTitle, String audioGroupKey,
            String passageText, String passagesJson, String audioUrl, Integer audioDurationSeconds,
            String imageUrl, String imageAlt, int displayOrder) {}

    private record QuestionDbRow(UUID id, UUID questionGroupId, int questionNumber, int partNumber,
            String questionText, String audioUrl, Integer audioDurationSeconds, String imageUrl,
            String imageAlt, int displayOrder) {}

    private record OptionDbRow(UUID id, UUID questionId, String optionLabel, String optionText, String imageUrl) {}

    private record AnswerKeyDbRow(UUID questionId, UUID correctOptionId, String explanation,
            String transcript, String translation) {}

    private static final String TEST_SELECT = """
            SELECT t.id, t.code, t.slug, t.title, t.collection_group, t.skill_category, t.difficulty,
                   t.duration_minutes, t.standard_total_questions, t.allow_part_selection,
                   t.available_duration_options::text AS available_duration_options_json,
                   t.thumbnail_url, t.sample_check_audio_url,
                   t.conversion_table_id, ct.version_code AS conversion_table_code,
                   t.status, t.active_version_number, t.attempts_count, t.version, t.updated_at,
                   EXISTS (SELECT 1 FROM toeic_test_working_drafts wd WHERE wd.test_id=t.id) AS has_working_draft
            FROM toeic_tests t
            LEFT JOIN toeic_conversion_tables ct ON ct.id=t.conversion_table_id
            """;

    public List<TestRow> listTests(TestStatus status, String collectionGroup, String q) {
        var args = new HashMap<String, Object>();
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        if (status != null) {
            where.append(" AND t.status=:status");
            args.put("status", status.name());
        }
        if (collectionGroup != null && !collectionGroup.isBlank()) {
            where.append(" AND lower(t.collection_group)=lower(:collectionGroup)");
            args.put("collectionGroup", collectionGroup.strip());
        }
        if (q != null && !q.isBlank()) {
            where.append(" AND strpos(lower(concat_ws(' ', t.title, t.code, t.collection_group)), lower(:q))>0");
            args.put("q", q.strip());
        }
        return jdbc.sql(TEST_SELECT + where + " ORDER BY t.updated_at DESC, t.created_at DESC")
                .params(args).query(TestRow.class).list();
    }

    public Optional<TestRow> findTest(UUID id) {
        return jdbc.sql(TEST_SELECT + " WHERE t.id=?").param(id).query(TestRow.class).optional();
    }

    public Optional<TestRow> lockTest(UUID id) {
        return jdbc.sql(TEST_SELECT + " WHERE t.id=? FOR UPDATE OF t").param(id).query(TestRow.class).optional();
    }

    public List<TestVersionSummary> versionHistory(UUID testId) {
        return jdbc.sql("""
                SELECT v.id AS version_id, v.version_number, v.version_code, v.conversion_table_id,
                       ct.version_code AS conversion_table_code, v.total_questions, v.is_published,
                       u.full_name AS published_by, v.published_at, v.change_note
                FROM toeic_test_versions v
                LEFT JOIN toeic_conversion_tables ct ON ct.id=v.conversion_table_id
                LEFT JOIN user_accounts u ON u.id=v.published_by_user_id
                WHERE v.test_id=? AND v.is_published=TRUE
                ORDER BY v.version_number DESC
                """).param(testId).query(TestVersionSummary.class).list();
    }

    public Optional<UUID> findVersionId(UUID testId, int versionNumber) {
        return jdbc.sql("SELECT id FROM toeic_test_versions WHERE test_id=? AND version_number=?")
                .params(testId, versionNumber).query(UUID.class).optional();
    }

    public Optional<UUID> findLatestVersionId(UUID testId) {
        return jdbc.sql("""
                SELECT id FROM toeic_test_versions WHERE test_id=?
                ORDER BY version_number DESC LIMIT 1
                """).param(testId).query(UUID.class).optional();
    }

    public int maxVersionNumber(UUID testId) {
        return jdbc.sql("SELECT COALESCE(MAX(version_number), 0)::int FROM toeic_test_versions WHERE test_id=?")
                .param(testId).query(Integer.class).single();
    }

    public VersionContent loadVersionContent(UUID testVersionId) {
        var partRows = jdbc.sql("""
                SELECT id, part_number, part_name, section, grouped_mode, allow_standalone_selection, instructions
                FROM toeic_test_parts WHERE test_version_id=? ORDER BY part_number ASC
                """).param(testVersionId).query(PartDbRow.class).list();
        var groupRows = jdbc.sql("""
                SELECT id, test_part_id, part_number, group_title, audio_group_key, passage_text,
                       passages::text AS passages_json, audio_url, audio_duration_seconds,
                       image_url, image_alt, display_order
                FROM toeic_question_groups WHERE test_version_id=? ORDER BY part_number ASC, display_order ASC
                """).param(testVersionId).query(GroupDbRow.class).list();
        var questionRows = jdbc.sql("""
                SELECT id, question_group_id, question_number, part_number, question_text,
                       audio_url, audio_duration_seconds, image_url, image_alt, display_order
                FROM toeic_questions WHERE test_version_id=? ORDER BY question_number ASC, display_order ASC
                """).param(testVersionId).query(QuestionDbRow.class).list();
        var optionRows = jdbc.sql("""
                SELECT o.id, o.question_id, trim(o.option_label) AS option_label, o.option_text, o.image_url
                FROM toeic_question_options o
                JOIN toeic_questions q ON q.id=o.question_id
                WHERE q.test_version_id=?
                ORDER BY o.question_id, o.option_label ASC
                """).param(testVersionId).query(OptionDbRow.class).list();
        var keyRows = jdbc.sql("""
                SELECT k.question_id, k.correct_option_id, k.explanation, k.transcript, k.translation
                FROM toeic_answer_keys k
                JOIN toeic_questions q ON q.id=k.question_id
                WHERE q.test_version_id=?
                """).param(testVersionId).query(AnswerKeyDbRow.class).list();

        Map<UUID, List<AuthoringOption>> optionsByQ = new HashMap<>();
        for (var o : optionRows) {
            optionsByQ.computeIfAbsent(o.questionId(), k -> new ArrayList<>())
                    .add(new AuthoringOption(o.id().toString(), o.optionLabel(), o.optionText(), o.imageUrl()));
        }

        Map<UUID, List<AuthoringQuestion>> questionsByGroup = new HashMap<>();
        for (var q : questionRows) {
            questionsByGroup.computeIfAbsent(q.questionGroupId(), k -> new ArrayList<>())
                    .add(new AuthoringQuestion(q.id().toString(), q.questionNumber(), q.partNumber(),
                            q.questionGroupId().toString(), q.questionText(), q.audioUrl(),
                            q.audioDurationSeconds(), q.imageUrl(), q.imageAlt(),
                            List.copyOf(optionsByQ.getOrDefault(q.id(), List.of())), q.displayOrder()));
        }

        Map<UUID, List<AuthoringQuestionGroup>> groupsByPart = new HashMap<>();
        for (var g : groupRows) {
            List<String> passages = parseStringList(g.passagesJson());
            groupsByPart.computeIfAbsent(g.testPartId(), k -> new ArrayList<>())
                    .add(new AuthoringQuestionGroup(g.id().toString(), g.partNumber(), g.groupTitle(),
                            g.audioGroupKey(), g.passageText(), passages, g.audioUrl(),
                            g.audioDurationSeconds(), g.imageUrl(), g.imageAlt(), g.displayOrder(),
                            List.copyOf(questionsByGroup.getOrDefault(g.id(), List.of()))));
        }

        List<AuthoringTestPart> parts = partRows.stream()
                .map(p -> new AuthoringTestPart(p.partNumber(), p.partName(), p.section(), p.groupedMode(),
                        p.allowStandaloneSelection(), p.instructions(),
                        List.copyOf(groupsByPart.getOrDefault(p.id(), List.of()))))
                .toList();

        Map<String, AuthoringAnswerKey> answerKeys = new LinkedHashMap<>();
        for (var k : keyRows) {
            String qId = k.questionId().toString();
            answerKeys.put(qId, new AuthoringAnswerKey(qId, k.correctOptionId().toString(),
                    k.explanation(), k.transcript(), k.translation()));
        }
        return new VersionContent(parts, answerKeys);
    }

    public Optional<TestWorkingDraft> findWorkingDraft(UUID testId) {
        return jdbc.sql("""
                SELECT base_version_number, draft_payload::text AS draft_payload_json, updated_at
                FROM toeic_test_working_drafts WHERE test_id=?
                """).param(testId).query((rs, row) -> {
            int baseVersion = rs.getInt("base_version_number");
            String payloadJson = rs.getString("draft_payload_json");
            OffsetDateTime updatedAt = rs.getObject("updated_at", OffsetDateTime.class);
            DraftPayload payload = parseDraftPayload(payloadJson);
            return new TestWorkingDraft(baseVersion + 1,
                    payload.parts() == null ? List.of() : payload.parts(),
                    payload.answerKeys() == null ? Map.of() : payload.answerKeys(),
                    updatedAt);
        }).optional();
    }

    public void upsertWorkingDraft(UUID testId, int baseVersionNumber, List<AuthoringTestPart> parts,
            Map<String, AuthoringAnswerKey> answerKeys, UUID actorUserId) {
        String payloadJson = json.writeValueAsString(new DraftPayload(parts, answerKeys));
        jdbc.sql("""
                INSERT INTO toeic_test_working_drafts(test_id, base_version_number, draft_payload, updated_by_user_id)
                VALUES (?,?,CAST(? AS jsonb),?)
                ON CONFLICT (test_id) DO UPDATE
                SET base_version_number=EXCLUDED.base_version_number,
                    draft_payload=EXCLUDED.draft_payload,
                    updated_by_user_id=EXCLUDED.updated_by_user_id
                """).params(testId, baseVersionNumber, payloadJson, actorUserId).update();
    }

    public void deleteWorkingDraft(UUID testId) {
        jdbc.sql("DELETE FROM toeic_test_working_drafts WHERE test_id=?").param(testId).update();
    }

    public UUID insertTest(String code, String slug, String title, String collectionGroup, String difficulty,
            int durationMinutes, int standardTotalQuestions, boolean allowPartSelection,
            List<Integer> availableDurationOptions, String thumbnailUrl, String sampleCheckAudioUrl,
            UUID conversionTableId, UUID actorUserId) {
        String durJson = json.writeValueAsString(availableDurationOptions);
        return jdbc.sql("""
                INSERT INTO toeic_tests(code, slug, title, collection_group, skill_category, difficulty,
                    duration_minutes, standard_total_questions, allow_part_selection,
                    available_duration_options, thumbnail_url, sample_check_audio_url,
                    conversion_table_id, status, active_version_number, attempts_count, created_by_user_id)
                VALUES (?,?,?,?,'listening_reading',?,?,?,?,CAST(? AS jsonb),?,?,?,'draft',0,0,?)
                RETURNING id
                """).params(code, slug, title, collectionGroup, difficulty, durationMinutes,
                standardTotalQuestions, allowPartSelection, durJson, thumbnailUrl, sampleCheckAudioUrl,
                conversionTableId, actorUserId).query(UUID.class).single();
    }

    public int updateTestMetadata(UUID id, String title, String collectionGroup, String difficulty,
            UUID conversionTableId, int durationMinutes, boolean allowPartSelection,
            List<Integer> availableDurationOptions, String thumbnailUrl, String sampleCheckAudioUrl,
            int expectedVersion) {
        String durJson = json.writeValueAsString(availableDurationOptions);
        return jdbc.sql("""
                UPDATE toeic_tests
                SET title=?, collection_group=?, difficulty=?, conversion_table_id=?,
                    duration_minutes=?, allow_part_selection=?, available_duration_options=CAST(? AS jsonb),
                    thumbnail_url=?, sample_check_audio_url=?, version=version+1
                WHERE id=? AND version=?
                """).params(title, collectionGroup, difficulty, conversionTableId, durationMinutes,
                allowPartSelection, durJson, thumbnailUrl, sampleCheckAudioUrl, id, expectedVersion).update();
    }

    public void updateTestPublishedState(UUID id, int activeVersionNumber) {
        jdbc.sql("""
                UPDATE toeic_tests
                SET status='published', active_version_number=?, version=version+1
                WHERE id=?
                """).params(activeVersionNumber, id).update();
    }

    public void updateTestStatus(UUID id, TestStatus status) {
        jdbc.sql("UPDATE toeic_tests SET status=?, version=version+1 WHERE id=?")
                .params(status.name(), id).update();
    }

    public UUID insertVersion(UUID testId, int versionNumber, String versionCode, UUID conversionTableId,
            int totalQuestions, boolean isPublished, UUID publishedByUserId, String changeNote) {
        return jdbc.sql("""
                INSERT INTO toeic_test_versions(test_id, version_number, version_code, conversion_table_id,
                    total_questions, is_published, published_by_user_id, published_at, change_note)
                VALUES (?,?,?,?,?,?,?,CASE WHEN ? THEN NOW() ELSE NULL END,?)
                RETURNING id
                """).params(testId, versionNumber, versionCode, conversionTableId, totalQuestions,
                isPublished, isPublished ? publishedByUserId : null, isPublished,
                changeNote == null ? "" : changeNote.strip()).query(UUID.class).single();
    }

    public void updateDraftVersionMeta(UUID versionId, UUID conversionTableId, int totalQuestions) {
        jdbc.sql("UPDATE toeic_test_versions SET conversion_table_id=?, total_questions=? WHERE id=?")
                .params(conversionTableId, totalQuestions, versionId).update();
    }

    public void markVersionPublished(UUID versionId, UUID conversionTableId, int totalQuestions,
            UUID publishedByUserId, String changeNote) {
        jdbc.sql("""
                UPDATE toeic_test_versions
                SET conversion_table_id=?, total_questions=?, is_published=TRUE,
                    published_by_user_id=?, published_at=NOW(), change_note=?
                WHERE id=?
                """).params(conversionTableId, totalQuestions, publishedByUserId,
                changeNote == null ? "" : changeNote.strip(), versionId).update();
    }

    public void replaceVersionContent(UUID testVersionId, List<AuthoringTestPart> parts,
            Map<String, AuthoringAnswerKey> answerKeys) {
        // Delete answer keys first because correct_option_id references toeic_question_options with ON DELETE RESTRICT.
        jdbc.sql("""
                DELETE FROM toeic_answer_keys
                WHERE question_id IN (SELECT id FROM toeic_questions WHERE test_version_id=?)
                """).param(testVersionId).update();
        jdbc.sql("DELETE FROM toeic_test_parts WHERE test_version_id=?").param(testVersionId).update();

        int partOrder = 0;
        for (var part : parts) {
            partOrder++;
            UUID partId = jdbc.sql("""
                    INSERT INTO toeic_test_parts(test_version_id, part_number, part_name, section,
                        grouped_mode, allow_standalone_selection, instructions, display_order)
                    VALUES (?,?,?,?,?,?,?,?) RETURNING id
                    """).params(testVersionId, part.partNumber(), part.partName(), part.section(),
                    part.groupedMode(), part.allowStandaloneSelection(), part.instructions(), partOrder)
                    .query(UUID.class).single();

            for (var grp : part.groups()) {
                UUID groupId = UUID.fromString(grp.id());
                String passagesJson = json.writeValueAsString(grp.passages() == null ? List.of() : grp.passages());
                jdbc.sql("""
                        INSERT INTO toeic_question_groups(id, test_version_id, test_part_id, part_number,
                            group_title, audio_group_key, passage_text, passages, audio_url,
                            audio_duration_seconds, image_url, image_alt, display_order)
                        VALUES (?,?,?,?,?,?,?,CAST(? AS jsonb),?,?,?,?,?)
                        """).params(groupId, testVersionId, partId, part.partNumber(), grp.groupTitle(),
                        grp.audioGroupId(), grp.passageText(), passagesJson, grp.audioUrl(),
                        grp.audioDurationSeconds(), grp.imageUrl(), grp.imageAlt(), grp.displayOrder()).update();

                for (var q : grp.questions()) {
                    UUID qId = UUID.fromString(q.id());
                    jdbc.sql("""
                            INSERT INTO toeic_questions(id, test_version_id, test_part_id, question_group_id,
                                question_number, part_number, question_text, audio_url,
                                audio_duration_seconds, image_url, image_alt, display_order)
                            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                            """).params(qId, testVersionId, partId, groupId, q.questionNumber(),
                            part.partNumber(), q.questionText(), q.audioUrl(), q.audioDurationSeconds(),
                            q.imageUrl(), q.imageAlt(), q.displayOrder()).update();

                    Set<UUID> insertedOptionIds = new HashSet<>();
                    for (var opt : q.options()) {
                        UUID optId = UUID.fromString(opt.id());
                        insertedOptionIds.add(optId);
                        jdbc.sql("""
                                INSERT INTO toeic_question_options(id, question_id, option_label, option_text, image_url)
                                VALUES (?,?,?,?,?)
                                """).params(optId, qId, opt.label(), opt.text(),
                                opt.imageUrl() == null ? "" : opt.imageUrl()).update();
                    }

                    var key = answerKeys.get(q.id());
                    if (key != null && key.correctOptionId() != null && !key.correctOptionId().isBlank()) {
                        try {
                            UUID correctOptId = UUID.fromString(key.correctOptionId());
                            if (insertedOptionIds.contains(correctOptId)) {
                                jdbc.sql("""
                                        INSERT INTO toeic_answer_keys(question_id, correct_option_id,
                                            explanation, transcript, translation)
                                        VALUES (?,?,?,?,?)
                                        """).params(qId, correctOptId,
                                        key.explanation() == null ? "" : key.explanation(),
                                        key.transcript() == null ? "" : key.transcript(),
                                        key.translation() == null ? "" : key.translation()).update();
                            }
                        } catch (IllegalArgumentException ignored) {
                            // Unset or invalid draft answer key; validator blocks publish until resolved.
                        }
                    }
                }
            }
        }
    }

    public List<Integer> parseIntList(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return List.of(15, 30, 45, 60, 90, 120);
        try {
            return json.readValue(rawJson, INT_LIST);
        } catch (RuntimeException ex) {
            return List.of(15, 30, 45, 60, 90, 120);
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

    private DraftPayload parseDraftPayload(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return new DraftPayload(List.of(), Map.of());
        try {
            return json.readValue(rawJson, DraftPayload.class);
        } catch (RuntimeException ex) {
            return new DraftPayload(List.of(), Map.of());
        }
    }
}
