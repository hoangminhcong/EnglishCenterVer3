package englishcenter.modules.cms.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.cms.dto.CmsDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
public class CmsRepository {
    private static final String BRANCHES = """
            SELECT id, code, name, short_label, study_mode, city, district, address, phone, email, working_hours,
                   lat, lng, image_url, google_maps_url, is_active, show_on_map, show_in_schedule, display_order
            FROM branches
            """;
    private static final String NEWS = """
            SELECT id, slug, title, excerpt, category, thumbnail_url, blocks, status, published_date, author_name,
                   updated_at FROM news_posts
            """;
    private static final String ACHIEVEMENTS = """
            SELECT id, slug, student_full_name, anonymize_name, course_id, course_name, exam_year, listening_score,
                   reading_score, total_score, certificate_image_url, share_quote, public_consent_granted, status,
                   published_date, updated_at FROM student_achievements
            """;

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public CmsRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public List<BranchRecord> branches() {
        return jdbc.sql(BRANCHES + " ORDER BY display_order, name, id").query(BranchRecord.class).list();
    }

    public List<BranchRecord> publicBranches(String scope) {
        return jdbc.sql(BRANCHES + """
                WHERE is_active AND (:scope <> 'map' OR (show_on_map AND study_mode='Offline'))
                    AND (:scope <> 'schedule' OR show_in_schedule)
                ORDER BY display_order, name, id
                """).param("scope", scope).query(BranchRecord.class).list();
    }

    public Optional<BranchRecord> branch(UUID id) {
        return jdbc.sql(BRANCHES + " WHERE id = ? FOR UPDATE").param(id).query(BranchRecord.class).optional();
    }

    public BranchRecord saveBranch(BranchRecord row, boolean create) {
        String sql = create ? """
                INSERT INTO branches(id, code, name, short_label, study_mode, city, district, address, phone, email,
                    working_hours, lat, lng, image_url, google_maps_url, is_active, show_on_map, show_in_schedule, display_order)
                VALUES (:id, :code, :name, :shortLabel, :studyMode, :city, :district, :address, :phone, :email,
                    :workingHours, :lat, :lng, :imageUrl, :googleMapsUrl, :isActive, :showOnMap, :showInSchedule, :displayOrder)
                """ : """
                UPDATE branches SET code=:code, name=:name, short_label=:shortLabel, study_mode=:studyMode, city=:city,
                    district=:district, address=:address, phone=:phone, email=:email, working_hours=:workingHours,
                    lat=:lat, lng=:lng, image_url=:imageUrl, google_maps_url=:googleMapsUrl, is_active=:isActive,
                    show_on_map=:showOnMap, show_in_schedule=:showInSchedule, display_order=:displayOrder WHERE id=:id
                """;
        jdbc.sql(sql).paramSource(row).update();
        return row;
    }

    public Optional<CenterInfoSettings> center(boolean lock) {
        String sql = """
                SELECT c.*, (SELECT u.full_name FROM user_accounts u WHERE u.id=c.updated_by_user_id) AS updated_by
                FROM center_info c WHERE singleton_key='DEFAULT'
                """;
        return jdbc.sql(sql + (lock ? " FOR UPDATE" : "")).query((rs, i) -> new CenterInfoSettings(
                rs.getString("name"), rs.getString("slogan"), rs.getString("intro"), rs.getString("hotline"),
                rs.getString("email"), rs.getString("address"),
                json.readValue(rs.getString("working_hours"), new TypeReference<List<Hours>>() {}),
                json.readValue(rs.getString("social_links"), SocialLinks.class), rs.getString("copyright_text"),
                rs.getTimestamp("updated_at").toInstant(), rs.getString("updated_by"))).optional();
    }

    public CenterInfoSettings saveCenter(CenterInfoSettings data, UUID actor, boolean create) {
        String sql = create ? """
                INSERT INTO center_info(name, slogan, intro, hotline, email, address, working_hours, social_links,
                    copyright_text, updated_by_user_id) VALUES (?,?,?,?,?,?,CAST(? AS JSONB),CAST(? AS JSONB),?,?)
                """ : """
                UPDATE center_info SET name=?, slogan=?, intro=?, hotline=?, email=?, address=?,
                    working_hours=CAST(? AS JSONB), social_links=CAST(? AS JSONB), copyright_text=?, updated_by_user_id=?
                WHERE singleton_key='DEFAULT'
                """;
        jdbc.sql(sql).params(data.name().strip(), data.slogan(), data.intro(), data.hotline(), data.email(),
                data.address(), json.writeValueAsString(data.workingHours()), json.writeValueAsString(data.socialLinks()),
                data.copyrightText(), actor).update();
        return center(false).orElseThrow();
    }

    private static final String PUBLISHED_NEWS = NEWS + " WHERE status='published' AND published_date <= :today ";

    public List<NewsRecord> publishedNews(LocalDate today) {
        return jdbc.sql(PUBLISHED_NEWS + "ORDER BY published_date DESC, updated_at DESC, id")
                .param("today", today).query(this::mapNews).list();
    }

    public Optional<NewsRecord> publishedNews(String key, LocalDate today) {
        return jdbc.sql(PUBLISHED_NEWS + """
                AND (slug=:key OR CAST(id AS VARCHAR(36))=LOWER(:key))
                ORDER BY CASE WHEN CAST(id AS VARCHAR(36))=LOWER(:key) THEN 0 ELSE 1 END LIMIT 1
                """).param("key", key).param("today", today).query(this::mapNews).optional();
    }

    public List<AchievementRecord> publishedAchievements(LocalDate today) {
        return jdbc.sql(ACHIEVEMENTS + """
                WHERE status='published' AND public_consent_granted AND published_date <= ?
                ORDER BY exam_year DESC, total_score DESC, id
                """).param(today).query(AchievementRecord.class).list();
    }

    public List<NewsRecord> news() {
        return jdbc.sql(NEWS + " ORDER BY published_date DESC, updated_at DESC, id").query(this::mapNews).list();
    }

    public Optional<NewsRecord> news(UUID id) {
        return jdbc.sql(NEWS + " WHERE id=? FOR UPDATE").param(id).query(this::mapNews).optional();
    }

    private NewsRecord mapNews(java.sql.ResultSet rs, int index) throws java.sql.SQLException {
        return new NewsRecord(rs.getObject("id", UUID.class), rs.getString("slug"), rs.getString("title"),
                rs.getString("excerpt"), rs.getString("category"), rs.getString("thumbnail_url"),
                json.readValue(rs.getString("blocks"), new TypeReference<List<Block>>() {}),
                rs.getString("status"), rs.getDate("published_date").toLocalDate(), rs.getString("author_name"),
                rs.getTimestamp("updated_at").toInstant());
    }

    public NewsRecord saveNews(NewsRecord row, UUID actor, boolean create) {
        String sql = create ? """
                INSERT INTO news_posts(created_by_user_id, slug, title, excerpt, category, thumbnail_url, blocks,
                    status, published_date, author_name, id) VALUES (:actor, :slug, :title, :excerpt, :category,
                    :thumbnail, CAST(:blocks AS JSONB), :status, :published, :author, :id)
                """ : """
                UPDATE news_posts SET slug=:slug, title=:title, excerpt=:excerpt, category=:category,
                    thumbnail_url=:thumbnail, blocks=CAST(:blocks AS JSONB), status=:status, published_date=:published,
                    author_name=:author WHERE id=:id
                """;
        jdbc.sql(sql).param("actor", actor).param("slug", row.slug()).param("title", row.title())
                .param("excerpt", row.excerpt()).param("category", row.category()).param("thumbnail", row.thumbnailUrl())
                .param("blocks", json.writeValueAsString(row.blocks())).param("status", row.status())
                .param("published", row.publishedDate()).param("author", row.authorName()).param("id", row.id()).update();
        return news(row.id()).orElseThrow();
    }

    public List<AchievementRecord> achievements() {
        return jdbc.sql(ACHIEVEMENTS + " ORDER BY exam_year DESC, total_score DESC, id")
                .query(AchievementRecord.class).list();
    }

    public Optional<AchievementRecord> achievement(UUID id) {
        return jdbc.sql(ACHIEVEMENTS + " WHERE id=? FOR UPDATE").param(id).query(AchievementRecord.class).optional();
    }

    public Optional<String> courseName(UUID id) {
        return jdbc.sql("SELECT name FROM courses WHERE id=?").param(id).query(String.class).optional();
    }

    public AchievementRecord saveAchievement(UUID id, AchievementInput data, String course, String certificate,
            boolean consent, java.time.LocalDate date, UUID actor, boolean create) {
        // The database generates total_score. The public identifier never contains a student's name.
        if (create) {
            jdbc.sql("""
                    INSERT INTO student_achievements(id, slug, student_full_name, anonymize_name, course_id,
                        course_name, exam_year, listening_score, reading_score, certificate_image_url, share_quote,
                        public_consent_granted, status, published_date, created_by_user_id)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """).params(id, "toeic-" + id, data.studentFullName().strip(), Boolean.TRUE.equals(data.anonymizeName()),
                            data.courseId(), course, data.examYear(), data.listeningScore().intValueExact(),
                            data.readingScore().intValueExact(), certificate, data.shareQuote() == null ? "" : data.shareQuote(),
                            consent, data.status(), date, actor).update();
        } else {
            jdbc.sql("""
                    UPDATE student_achievements SET student_full_name=?, anonymize_name=COALESCE(?,anonymize_name),
                        course_id=?, course_name=?, exam_year=?, listening_score=?, reading_score=?,
                        certificate_image_url=?, share_quote=?, public_consent_granted=?, status=?, published_date=?
                    WHERE id=?
                    """).params(data.studentFullName().strip(), data.anonymizeName(), data.courseId(), course,
                            data.examYear(), data.listeningScore().intValueExact(), data.readingScore().intValueExact(),
                            certificate, data.shareQuote() == null ? "" : data.shareQuote(), consent,
                            data.status(), date, id).update();
        }
        return achievement(id).orElseThrow();
    }
}
