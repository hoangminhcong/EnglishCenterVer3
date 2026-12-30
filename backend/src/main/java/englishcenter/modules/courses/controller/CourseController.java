package englishcenter.modules.courses.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.courses.dto.CourseDtos.*;
import englishcenter.modules.courses.service.CourseService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Anh Đoàn] Phase 04 · Quản trị danh mục khóa học và combo khóa học (API #68–73).
@RestController
@RequestMapping("/staff")
public class CourseController {
    private final CourseService courses;

    public CourseController(CourseService courses) {
        this.courses = courses;
    }

    // [#68 | Anh Đoàn] Xem danh sách khóa học (Admin lấy kèm details/version; Giáo vụ dùng context CLASS_CREATE|CURRICULUM).
    @GetMapping("/courses")
    List<CourseRecord> list(@AuthenticationPrincipal SessionPrincipal caller,
                            @RequestParam(required = false) CourseContext context,
                            @RequestParam(required = false) CourseStatus status) {
        return courses.list(caller.user(), context, status);
    }

    // [#69 | Anh Đoàn] Admin tạo khóa học mới (kèm nội dung trang chi tiết details nếu có).
    @PostMapping("/courses")
    @ResponseStatus(HttpStatus.CREATED)
    CourseRecord create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody UpsertCourseRequest body) {
        return courses.save(caller.user(), null, body);
    }

    // [#70 | Anh Đoàn] Admin cập nhật thông tin chung và trang chi tiết khóa học (có kiểm tra version).
    @PutMapping("/courses/{id}")
    CourseRecord update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody UpsertCourseRequest body) {
        return courses.save(caller.user(), id, body);
    }

    // [#71 | Anh Đoàn] Xem danh sách combo khóa học và thứ tự lộ trình.
    @GetMapping("/course-combos")
    List<CourseComboRecord> combos(@AuthenticationPrincipal SessionPrincipal caller) {
        return courses.combos(caller.user());
    }

    // [#72 | Anh Đoàn] Admin tạo combo khóa học mới (tối thiểu 2 khóa khác nhau) và giá niêm yết.
    @PostMapping("/course-combos")
    @ResponseStatus(HttpStatus.CREATED)
    CourseComboRecord createCombo(@AuthenticationPrincipal SessionPrincipal caller,
                                  @Valid @RequestBody UpsertCourseComboRequest body) {
        return courses.saveCombo(caller.user(), null, body);
    }

    // [#73 | Anh Đoàn] Admin chỉnh sửa combo khóa học, thứ tự khóa, giá và trạng thái.
    @PutMapping("/course-combos/{id}")
    CourseComboRecord updateCombo(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                  @Valid @RequestBody UpsertCourseComboRequest body) {
        return courses.saveCombo(caller.user(), id, body);
    }
}
