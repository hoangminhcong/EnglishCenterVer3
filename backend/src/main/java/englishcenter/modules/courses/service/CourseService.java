package englishcenter.modules.courses.service;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import englishcenter.common.exception.ApiException;
import englishcenter.common.validation.WebUrls;
import englishcenter.modules.courses.dto.CourseDetails;
import englishcenter.modules.courses.dto.CourseDtos.*;
import englishcenter.modules.courses.repository.CourseRepository;
import englishcenter.modules.courses.repository.CourseRepository.ComboHeader;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Anh Đoàn] Phase 04 / 05 · Nghiệp vụ danh mục khóa học, combo (#68–73), khóa học công khai (#13–14) và cung cấp gói đăng ký cho Sale.
@Service
@Transactional(readOnly = true)
public class CourseService {
    private final CourseRepository courses;

    public CourseService(CourseRepository courses) {
        this.courses = courses;
    }

    // [#13 | Anh Đoàn] Lấy danh sách khóa học ACTIVE hiển thị trên Website công khai (lọc theo featured nếu có).
    public List<CourseRecord> publicCourses(Boolean featured) {
        return courses.list(CourseStatus.ACTIVE).stream()
                .filter(course -> featured == null || course.isFeatured() == featured).toList();
    }

    // [#14 | Anh Đoàn] Xem chi tiết 1 khóa học ACTIVE theo slug (kèm nội dung trang chi tiết details).
    public CourseRecord publicCourse(String slug) {
        return courses.activeCourse(slug).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy khóa học."));
    }

    // [Dùng bởi #101 (Sale) | Anh Đoàn] Trả danh sách khóa lẻ hoặc combo đang ACTIVE phục vụ bước chọn sản phẩm ghi danh.
    public List<Offer> registrationOffers(boolean combos) {
        var active = courses.list(CourseStatus.ACTIVE);
        if (!combos) return active.stream().map(course -> offer(null, List.of(course))).toList();
        Map<UUID, CourseRecord> byId = active.stream().collect(Collectors.toMap(CourseRecord::id, c -> c));
        return courses.combos().stream()
                .filter(c -> c.status() == CourseStatus.ACTIVE && c.courseIds().size() >= 2
                        && byId.keySet().containsAll(c.courseIds()))
                .map(c -> offer(c, c.courseIds().stream().map(byId::get).toList())).toList();
    }

    // [Dùng bởi #104–106 (Sale) | Anh Đoàn] Tải thông tin khóa lẻ/combo đang mở bán (có tùy chọn khóa dòng khi chốt ghi danh).
    public Offer registrationOffer(UUID id, boolean combo, boolean lock) {
        var unavailable = new ApiException(CONFLICT, "Khóa học hoặc combo không còn mở đăng ký.");
        ComboHeader header = combo ? courses.offerCombo(id, lock)
                .filter(c -> c.status() == CourseStatus.ACTIVE).orElseThrow(() -> unavailable) : null;
        var steps = courses.offerCourses(id, combo, lock);
        if (steps.size() < (combo ? 2 : 1) || steps.stream().anyMatch(c -> c.status() != CourseStatus.ACTIVE)) {
            throw unavailable;
        }
        return offer(header == null ? null : header.withCourses(steps.stream().map(CourseRecord::id).toList()), steps);
    }

    private Offer offer(CourseComboRecord combo, List<CourseRecord> courses) {
        var first = courses.getFirst();
        var ids = courses.stream().map(CourseRecord::id).toList();
        var steps = courses.stream().map(c -> new CourseStep(c.id(), c.id(), c.name(), c.sessionsCount())).toList();
        return combo == null
                ? new Offer(first.id(), first.id(), null, first.code(), first.name(), first.listedTuitionVnd(),
                        null, first.id(), ids, steps, first.version(), first.minEntryScore())
                : new Offer(combo.id(), null, combo.id(), combo.code(), combo.name(), null, combo.priceVnd(),
                        first.id(), ids, steps, combo.version(), first.minEntryScore());
    }

    // [#68 | Anh Đoàn] Admin hoặc Giáo vụ xem danh sách khóa học (Admin không truyền context sẽ nhận thêm details và version).
    public List<CourseRecord> list(AuthUserSession user, CourseContext context, CourseStatus status) {
        require(user, true, "courses.view", "classes.view", "course-content.view", "training.view", "toeic_config.view");
        if (context == CourseContext.CLASS_CREATE) {
            if (status != null && status != CourseStatus.ACTIVE) return List.of();
            return courses.list(CourseStatus.ACTIVE);
        }
        return courses.list(status, context == null && "ADMIN".equals(user.role()));
    }

    // [#69 (id == null), #70 (id != null) | Anh Đoàn] Admin tạo hoặc cập nhật khóa học và nội dung details (kiểm tra điểm đầu ra, URL media và version).
    @Transactional
    public CourseRecord save(AuthUserSession user, UUID id, UpsertCourseRequest input) {
        boolean create = id == null;
        require(user, false, create ? "courses.create" : "courses.update");
        if (input.minEntryScore() != null && input.passingScore() != null
                && input.passingScore() < input.minEntryScore()) {
            throw new ApiException(BAD_REQUEST, "Điểm đầu ra không được thấp hơn điểm đầu vào.");
        }
        String thumbnail = WebUrls.url(input.thumbnailUrl(), true);
        if (input.details() != null) {
            validateDetails(input.details());
            if (!create && input.version() == null) {
                throw new ApiException(BAD_REQUEST, "Cần phiên bản khóa học để lưu nội dung chi tiết.");
            }
        }
        if (!create) {
            int current = courses.lockVersion(id).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy khóa học."));
            checkVersion(input.version(), current);
        }
        return courses.save(create ? UUID.randomUUID() : id, input, thumbnail, create);
    }

    private static void validateDetails(CourseDetails details) {
        WebUrls.url(details.bannerImage(), true);
        if (details.introduction() != null && details.introduction().images() != null) {
            details.introduction().images().forEach(image -> WebUrls.url(image.src(), true));
        }
        if (details.benefits() != null) WebUrls.url(details.benefits().image(), true);
        if (details.gallery() != null) details.gallery().forEach(image -> WebUrls.url(image.src(), true));
        if (details.expectedOutcomes() != null && details.expectedOutcomes().media() != null) {
            var media = details.expectedOutcomes().media();
            WebUrls.url(media.thumbnailUrl(), true);
            String video = WebUrls.url(media.videoUrl(), true);
            if (!video.isEmpty() && !video.matches("(?i).+[.](mp4|webm)([?].*)?")
                    && !video.matches("(?i)https://((www[.])?youtube[.]com|www[.]youtube-nocookie[.]com|youtu[.]be|player[.]vimeo[.]com)/.+")) {
                throw new ApiException(BAD_REQUEST, "Dùng liên kết YouTube, Vimeo hoặc tệp MP4, WebM.");
            }
        }
    }

    // [#71 | Anh Đoàn] Admin xem danh sách toàn bộ combo khóa học.
    public List<CourseComboRecord> combos(AuthUserSession user) {
        require(user, false, "courses.view");
        return courses.combos();
    }

    // [#72 (id == null), #73 (id != null) | Anh Đoàn] Admin tạo hoặc sửa combo (tối thiểu 2 khóa khác nhau, kiểm tra version và thứ tự lộ trình).
    @Transactional
    public CourseComboRecord saveCombo(AuthUserSession user, UUID id, UpsertCourseComboRequest input) {
        boolean create = id == null;
        require(user, false, create ? "courses.create" : "courses.update");
        List<UUID> ids = input.courseIds();
        if (new HashSet<>(ids).size() != ids.size()) {
            throw new ApiException(BAD_REQUEST, "Các khóa học trong combo phải khác nhau.");
        }
        String code = input.code();
        int version = 1;
        if (create) {
            id = UUID.randomUUID();
            if (code.isEmpty()) code = "CB-" + id.toString().toUpperCase(java.util.Locale.ROOT);
        } else {
            ComboHeader current = courses.lockCombo(id).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy combo."));
            checkVersion(input.version(), current.version());
            if (code.isEmpty()) code = current.code();
            version = current.version() + 1;
        }
        if (courses.countCourses(ids) != ids.size()) {
            throw new ApiException(BAD_REQUEST, "Có khóa học không tồn tại trong lộ trình.");
        }
        var combo = new ComboHeader(id, code, input.name(), input.priceVnd(), input.status(), version);
        courses.saveCombo(combo, ids, create);
        return combo.withCourses(ids);
    }

    private static void require(AuthUserSession user, boolean allowAcademic, String... permissions) {
        boolean roleAllowed = "ADMIN".equals(user.role()) || (allowAcademic && "ACADEMIC".equals(user.role()));
        if (!roleAllowed || !"STAFF".equals(user.portalType()) || !"ALL".equals(user.scopeType())
                || Arrays.stream(permissions).noneMatch(user.permissions()::contains)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác này.");
        }
    }

    private static void checkVersion(Integer expected, int current) {
        if (expected != null && expected != current) {
            throw new ApiException(CONFLICT, "Dữ liệu đã thay đổi. Hãy tải lại và kiểm tra trước khi lưu.");
        }
    }
}
