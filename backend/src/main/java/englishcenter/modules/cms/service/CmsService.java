package englishcenter.modules.cms.service;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.cms.dto.CmsDtos.*;
import englishcenter.modules.cms.repository.CmsRepository;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static englishcenter.common.validation.WebUrls.url;
import static englishcenter.modules.cms.service.CmsAccess.requireAny;
import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Anh Đoàn] Phase 03 / 05 · Nghiệp vụ CMS: cơ sở, thông tin trung tâm, tin tức, vinh danh cho cả Admin (#57–67) và Website công khai (#11–12, #17–19).
@Service
@Transactional(readOnly = true)
public class CmsService {
    private final CmsRepository cms;
    private final Clock clock;

    public CmsService(CmsRepository cms, Clock clock) {
        this.cms = cms;
        this.clock = clock;
    }

    // [#11 | Anh Đoàn] Lấy thông tin chung của trung tâm cho Website công khai.
    public CenterInfoSettings publicCenter() {
        var row = cms.center(false).orElseThrow(CmsService::missing);
        return new CenterInfoSettings(row.name(), row.slogan(), row.intro(), row.hotline(), row.email(), row.address(),
                row.workingHours(), row.socialLinks(), row.copyrightText(), row.updatedAt(), null);
    }

    // [#12 | Anh Đoàn] Lấy danh sách cơ sở đang hoạt động theo phạm vi hiển thị (all-active/map/schedule).
    public List<BranchRecord> publicBranches(String scope) {
        return cms.publicBranches(scope);
    }

    // [#18 | Anh Đoàn] Lấy danh sách tin tức đã xuất bản trên Website công khai.
    public List<NewsRecord> publishedNews() {
        return cms.publishedNews(LocalDate.now(clock));
    }

    // [#19 | Anh Đoàn] Lấy chi tiết 1 bài tin tức đã xuất bản theo ID/slug.
    public NewsRecord publishedNews(String key) {
        return cms.publishedNews(key, LocalDate.now(clock)).orElseThrow(CmsService::missing);
    }

    // [#17 | Anh Đoàn] Lấy danh sách vinh danh đã xuất bản (tự ẩn tên/slug/ảnh chứng chỉ nếu bật anonymizeName).
    public List<AchievementRecord> publishedAchievements() {
        return cms.publishedAchievements(LocalDate.now(clock)).stream().map(row -> {
            if (!row.anonymizeName()) return row;
            // Slug cũ và ảnh chứng chỉ cũng có thể chứa tên thật.
            return new AchievementRecord(row.id(), "toeic-" + row.id(), "Học viên ẩn danh", true,
                    row.courseId(), row.courseName(), row.examYear(), row.listeningScore(), row.readingScore(),
                    row.totalScore(), "", row.shareQuote(), true, row.status(), row.publishedDate(), row.updatedAt());
        }).toList();
    }

    // [#57 | Anh Đoàn] Admin xem danh sách quản trị tất cả cơ sở.
    public List<BranchRecord> branches(AuthUserSession user) {
        requireAny(user, "branches.view");
        return cms.branches();
    }

    // [#58 (id == null), #59 (id != null) | Anh Đoàn] Admin thêm mới hoặc cập nhật thông tin cơ sở đào tạo.
    @Transactional
    public BranchRecord saveBranch(AuthUserSession user, UUID id, BranchInput input) {
        boolean create = id == null;
        requireAny(user, create ? "branches.create" : "branches.update");
        var old = create ? null : cms.branch(id).orElseThrow(CmsService::missing);
        UUID key = create ? UUID.randomUUID() : id;
        String code = fallback(input.code(), create ? "CS-" + key : old.code());
        String image = url(input.imageUrl(), true);
        var row = new BranchRecord(key, code, input.name().strip(), input.shortLabel().strip(), input.studyMode(),
                fallback(input.city(), "Hà Nội"), clean(input.district()), input.address().strip(), clean(input.phone()),
                clean(input.email()), fallback(input.workingHours(), "08:00–21:00"), input.lat(), input.lng(),
                image.isEmpty() ? null : image, url(input.googleMapsUrl(), false), !Boolean.FALSE.equals(input.isActive()),
                !Boolean.FALSE.equals(input.showOnMap()), !Boolean.FALSE.equals(input.showInSchedule()),
                input.displayOrder() == null ? 1 : input.displayOrder());
        return cms.saveBranch(row, create);
    }

    // [#60 | Anh Đoàn] Admin xem cấu hình thông tin chung của trung tâm.
    public CenterInfoSettings center(AuthUserSession user) {
        requireAny(user, "center_info.view");
        return cms.center(false).orElseThrow(CmsService::missing);
    }

    // [#61 | Anh Đoàn] Admin lưu cấu hình trung tâm (kiểm tra URL mạng xã hội, trùng mã khung giờ và version updatedAt).
    @Transactional
    public CenterInfoSettings saveCenter(AuthUserSession user, CenterInfoSettings input) {
        requireAny(user, "center_info.update");
        var links = input.socialLinks();
        for (String link : new String[]{links.facebook(), links.zalo(), links.messenger(), links.instagram(),
                links.youtube(), links.tiktok()}) url(link, false);
        var ids = new HashSet<String>();
        for (Hours slot : input.workingHours()) {
            if (!ids.add(slot.id())) throw new ApiException(BAD_REQUEST, "Mã khung giờ làm việc bị trùng.");
        }
        var before = cms.center(true);
        before.ifPresent(row -> checkVersion(input.updatedAt(), row.updatedAt()));
        return cms.saveCenter(input, user.userId(), before.isEmpty());
    }

    // [#62 | Anh Đoàn] Admin xem toàn bộ danh sách bài tin tức (nháp, xuất bản, lưu trữ).
    public List<NewsRecord> news(AuthUserSession user) {
        requireAny(user, "news.view");
        return cms.news();
    }

    // [#63 (id == null), #64 (id != null) | Anh Đoàn] Admin tạo mới hoặc sửa bài tin tức (kiểm tra quyền publish, khối nội dung và updatedAt).
    @Transactional
    public NewsRecord saveNews(AuthUserSession user, UUID id, NewsInput input) {
        boolean create = id == null;
        requireAny(user, create ? "news.create" : "news.update");
        var old = create ? null : cms.news(id).orElseThrow(CmsService::missing);
        if (!create) checkVersion(input.updatedAt(), old.updatedAt());
        if ("published".equals(input.status()) || (!create && "published".equals(old.status()))) {
            requireAny(user, "news.publish");
        }
        checkBlocks(input.blocks());
        UUID key = create ? UUID.randomUUID() : id;
        var row = new NewsRecord(key, input.slug() != null ? input.slug() : create ? slug(input.title(), key) : old.slug(),
                input.title().strip(), clean(input.excerpt()), fallback(input.category(), "Thông báo"),
                url(input.thumbnailUrl(), true), input.blocks(), input.status(),
                input.publishedDate() != null ? input.publishedDate() : create ? LocalDate.now(clock) : old.publishedDate(),
                fallback(input.authorName(), create ? "Ban biên tập English Center" : old.authorName()), null);
        return cms.saveNews(row, user.userId(), create);
    }

    // [#65 | Anh Đoàn] Admin xem danh sách hồ sơ thành tích/vinh danh học viên.
    public List<AchievementRecord> achievements(AuthUserSession user) {
        requireAny(user, "achievements.view");
        return cms.achievements();
    }

    // [#66 (id == null), #67 (id != null) | Anh Đoàn] Admin tạo mới hoặc sửa hồ sơ vinh danh (kiểm tra sự đồng ý xuất bản và bước 5 điểm).
    @Transactional
    public AchievementRecord saveAchievement(AuthUserSession user, UUID id, AchievementInput input) {
        boolean create = id == null;
        requireAny(user, create ? "achievements.create" : "achievements.update");
        var old = create ? null : cms.achievement(id).orElseThrow(CmsService::missing);
        if (!create) checkVersion(input.updatedAt(), old.updatedAt());
        boolean publishing = "published".equals(input.status());
        if (publishing || (!create && "published".equals(old.status()))) requireAny(user, "achievements.publish");
        boolean consent = input.publicConsentGranted() != null ? input.publicConsentGranted()
                : create || old.publicConsentGranted();
        if (publishing && !consent) {
            throw new ApiException(BAD_REQUEST, "Cần có sự đồng ý của học viên để xuất bản thành tích.");
        }
        for (var score : List.of(input.listeningScore(), input.readingScore())) {
            if (score.remainder(BigDecimal.valueOf(5)).signum() != 0) {
                throw new ApiException(BAD_REQUEST, "Điểm Listening và Reading phải theo bước 5 điểm.");
            }
        }
        String course = clean(input.courseName());
        if (input.courseId() != null) {
            var name = cms.courseName(input.courseId()).orElseThrow(() ->
                    new ApiException(BAD_REQUEST, "Khóa học không tồn tại."));
            if (course.isEmpty()) course = name;
            if (course.codePointCount(0, course.length()) > 160) {
                throw new ApiException(BAD_REQUEST, "Vui lòng nhập tên khóa học tối đa 160 ký tự.");
            }
        }
        LocalDate date = input.publishedDate() != null ? input.publishedDate()
                : create ? LocalDate.now(clock) : old.publishedDate();
        return cms.saveAchievement(create ? UUID.randomUUID() : id, input, course, url(input.certificateImageUrl(), true),
                consent, date, user.userId(), create);
    }

    private static void checkBlocks(List<Block> blocks) {
        var ids = new HashSet<String>();
        for (Block block : blocks) {
            boolean valid = switch (block.type()) {
                case "heading", "paragraph" -> !clean(block.text()).isEmpty();
                case "list" -> block.items() != null && !block.items().isEmpty();
                case "image" -> !url(block.src(), true).isEmpty();
                case "link" -> !clean(block.label()).isEmpty() && !url(block.href(), false).isEmpty();
                default -> false;
            };
            if (!valid || !ids.add(block.id())) {
                throw new ApiException(BAD_REQUEST, "Khối nội dung bị trùng mã hoặc thiếu dữ liệu.");
            }
        }
    }

    private static String slug(String title, UUID id) {
        String base = Normalizer.normalize(title.toLowerCase(Locale.ROOT).replace('đ', 'd'), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replaceAll("[^a-z0-9]+", "-");
        base = base.substring(0, Math.min(150, base.length())).replaceAll("^-|-$", "");
        return fallback(base, "tin") + "-" + id;
    }

    private static String clean(String value) { return value == null ? "" : value.strip(); }
    private static String fallback(String value, String other) { return clean(value).isEmpty() ? other : clean(value); }

    private static void checkVersion(Instant expected, Instant current) {
        if (expected != null && !expected.equals(current)) {
            throw new ApiException(CONFLICT, "Dữ liệu đã thay đổi. Hãy tải lại và kiểm tra trước khi lưu.");
        }
    }

    private static ApiException missing() {
        return new ApiException(NOT_FOUND, "Không tìm thấy dữ liệu cần thao tác.");
    }
}
