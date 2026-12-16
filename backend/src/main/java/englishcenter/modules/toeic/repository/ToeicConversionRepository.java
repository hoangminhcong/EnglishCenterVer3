package englishcenter.modules.toeic.repository;

import java.time.LocalDate;
import java.util.*;

import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ToeicConversionRepository {
    private final JdbcClient jdbc;

    public ToeicConversionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record TableMeta(UUID id, String versionCode, String title, LocalDate effectiveFrom, String status) {}

    public List<ConversionTable> listAll() {
        var metas = jdbc.sql("""
                SELECT id, version_code, title, effective_from, status
                FROM toeic_conversion_tables
                ORDER BY CASE WHEN status='active' THEN 0 WHEN status='draft' THEN 1 ELSE 2 END,
                         effective_from DESC, created_at DESC
                """).query(TableMeta.class).list();
        if (metas.isEmpty()) return List.of();
        Map<UUID, List<ConversionRow>> rowsByTable = new HashMap<>();
        jdbc.sql("""
                SELECT conversion_table_id, raw_correct_count, correct_count_label,
                       listening_scaled_score, reading_scaled_score
                FROM toeic_conversion_rows
                ORDER BY conversion_table_id, raw_correct_count ASC
                """).query(rs -> {
            UUID tableId = rs.getObject("conversion_table_id", UUID.class);
            rowsByTable.computeIfAbsent(tableId, k -> new ArrayList<>()).add(new ConversionRow(
                    rs.getInt("raw_correct_count"), rs.getString("correct_count_label"),
                    rs.getInt("listening_scaled_score"), rs.getInt("reading_scaled_score")));
        });
        return metas.stream()
                .map(m -> new ConversionTable(m.id(), m.versionCode(), m.title(), m.effectiveFrom(), m.status(),
                        List.copyOf(rowsByTable.getOrDefault(m.id(), List.of()))))
                .toList();
    }

    public Optional<ConversionTable> findById(UUID id) {
        var meta = jdbc.sql("""
                SELECT id, version_code, title, effective_from, status
                FROM toeic_conversion_tables WHERE id=?
                """).param(id).query(TableMeta.class).optional();
        if (meta.isEmpty()) return Optional.empty();
        var rows = jdbc.sql("""
                SELECT raw_correct_count, correct_count_label, listening_scaled_score, reading_scaled_score
                FROM toeic_conversion_rows WHERE conversion_table_id=? ORDER BY raw_correct_count ASC
                """).param(id).query(ConversionRow.class).list();
        var m = meta.get();
        return Optional.of(new ConversionTable(m.id(), m.versionCode(), m.title(), m.effectiveFrom(), m.status(), rows));
    }

    public Optional<TableMeta> lockTable(UUID id) {
        return jdbc.sql("""
                SELECT id, version_code, title, effective_from, status
                FROM toeic_conversion_tables WHERE id=? FOR UPDATE
                """).param(id).query(TableMeta.class).optional();
    }

    public Optional<UUID> findActiveTableId() {
        return jdbc.sql("""
                SELECT id FROM toeic_conversion_tables
                ORDER BY CASE WHEN status='active' THEN 0 ELSE 1 END, created_at DESC LIMIT 1
                """).query(UUID.class).optional();
    }

    public boolean existsById(UUID id) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM toeic_conversion_tables WHERE id=?)")
                .param(id).query(Boolean.class).single();
    }

    public int countRows(UUID tableId) {
        return jdbc.sql("SELECT count(*)::int FROM toeic_conversion_rows WHERE conversion_table_id=?")
                .param(tableId).query(Integer.class).single();
    }

    public UUID insertTable(String versionCode, String title, LocalDate effectiveFrom, UUID actorUserId) {
        return jdbc.sql("""
                INSERT INTO toeic_conversion_tables(version_code, title, effective_from, status, created_by_user_id)
                VALUES (?,?,?,'draft',?) RETURNING id
                """).params(versionCode, title, effectiveFrom, actorUserId).query(UUID.class).single();
    }

    public void updateTable(UUID id, String title, LocalDate effectiveFrom) {
        jdbc.sql("UPDATE toeic_conversion_tables SET title=?, effective_from=? WHERE id=?")
                .params(title, effectiveFrom, id).update();
    }

    public void replaceRows(UUID tableId, List<ConversionRow> rows) {
        jdbc.sql("DELETE FROM toeic_conversion_rows WHERE conversion_table_id=?").param(tableId).update();
        for (var row : rows) {
            jdbc.sql("""
                    INSERT INTO toeic_conversion_rows(conversion_table_id, raw_correct_count,
                        correct_count_label, listening_scaled_score, reading_scaled_score)
                    VALUES (?,?,?,?,?)
                    """).params(tableId, row.rawCorrectCount(), row.correctCountLabel(),
                    row.listeningScaledScore(), row.readingScaledScore()).update();
        }
    }

    public void archiveOtherActiveTables(UUID exceptId) {
        jdbc.sql("UPDATE toeic_conversion_tables SET status='archived' WHERE status='active' AND id<>?")
                .param(exceptId).update();
    }

    public void setActive(UUID id) {
        jdbc.sql("UPDATE toeic_conversion_tables SET status='active' WHERE id=?").param(id).update();
    }

    public boolean isReferencedByTests(UUID id) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM toeic_tests WHERE conversion_table_id=?)
                    OR EXISTS (SELECT 1 FROM toeic_test_versions WHERE conversion_table_id=?)
                """).params(id, id).query(Boolean.class).single();
    }

    public void deleteTable(UUID id) {
        jdbc.sql("DELETE FROM toeic_conversion_tables WHERE id=?").param(id).update();
    }
}
