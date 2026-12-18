package englishcenter.modules.training.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.repository.AcademicRepository;
import englishcenter.modules.training.repository.SyllabusRepository;
import englishcenter.modules.training.repository.TrainingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

@Service
@Transactional(readOnly = true)
public class AcademicService {
    private final TrainingRepository training;
    private final AcademicRepository academic;
    private final SyllabusRepository syllabus;
    private final Clock clock;

    public AcademicService(TrainingRepository training, AcademicRepository academic, SyllabusRepository syllabus,
                           Clock clock) {
        this.training = training;
        this.academic = academic;
        this.syllabus = syllabus;
        this.clock = clock;
    }

    public List<CenterClass> classes(AuthUserSession user, AcademicTab tab, ClassFilter filter) {
        requireAcademic(user, "classes.view");
        return training.academicClasses(filter, tab == AcademicTab.APPROVAL, user.permissions().contains("classes.update"));
    }

    @Transactional
    public CenterClass create(AuthUserSession user, CreateClass input) {
        requireAcademic(user, "classes.create");
        UUID id = academic.createClass(input, user.userId()).orElseThrow(() ->
                new ApiException(BAD_REQUEST, "Khóa học, cơ sở hoặc ca học không còn hoạt động."));
        return training.findClass(id);
    }

    @Transactional
    public CenterClass approve(AuthUserSession user, UUID id, ApproveClass input) {
        requireAcademic(user, "classes.update");
        var state = availableClass(id);
        if (state.version() != input.version()) throw staleClass();
        UUID teacher = null;
        if (input.applicationId() != null) {
            teacher = academic.lockApplicant(id, input.applicationId()).orElseThrow(() ->
                    new ApiException(CONFLICT, "Đơn nhận dạy không còn hợp lệ cho lớp này."));
        } else if (state.approved() || academic.hasPending(id)) {
            throw new ApiException(CONFLICT, "Hãy tải lại và chọn đơn nhận dạy cần duyệt.");
        }

        // Có thể mở tuyển sinh trước khi chốt giảng viên. Chỉ lập lịch một lần.
        if (!state.approved()) {
            String days = state.scheduleId().split("-", 2)[0];
            if (!days.matches("[2-7]+") || days.chars().distinct().count() != days.length()) {
                throw new ApiException(CONFLICT, "Không xác định được các ngày học từ mã ca.");
            }
            if (academic.generateSessions(id) != state.sessionsCount()) {
                throw new ApiException(CONFLICT, "Lịch học đã thay đổi, không thể tạo trùng buổi.");
            }
        }
        if (teacher != null) {
            if (academic.conflictingSchedule(id, teacher)) {
                throw new ApiException(CONFLICT, "Giảng viên đã có buổi dạy trùng lịch với lớp này.");
            }
            academic.review(id, input.applicationId(), user.userId());
        }
        if (academic.approve(id, teacher, input.version()) != 1) throw staleClass();
        return training.findClass(id);
    }

    private AcademicRepository.ClassState availableClass(UUID id) {
        var state = academic.lockClass(id).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lớp học."));
        if (!state.available()) throw staleClass();
        return state;
    }

    private static ApiException staleClass() {
        return new ApiException(CONFLICT, "Lớp đã thay đổi hoặc không còn nhận giảng viên. Vui lòng tải lại.");
    }

    public TeacherDashboard dashboard(AuthUserSession user, LocalDate today) {
        UUID teacher = requireTeacher(user, "teacher.dashboard.view");
        LocalDate date = today == null ? LocalDate.now(clock) : today;
        return new TeacherDashboard(academic.schedule(teacher, date, date.plusDays(1)),
                training.assignedClasses(teacher, TeachingStatus.TEACHING, null));
    }

    public TeacherItems<CenterClass> assigned(AuthUserSession user, TeachingStatus status, String q) {
        UUID teacher = requireTeacher(user, "teacher.classes.view");
        return new TeacherItems<>(training.assignedClasses(teacher, status, q));
    }

    public TeacherItems<TeacherSession> plans(AuthUserSession user, UUID classId, TeachingStatus status,
                                              boolean todayOnly, String q) {
        UUID teacher = requireTeacher(user, "teaching-plan.view");
        if (!academic.assigned(teacher, classId)) {
            throw new ApiException(FORBIDDEN, "Bạn không phụ trách lớp này.");
        }
        LocalDate date = LocalDate.now(clock);
        return new TeacherItems<>(academic.sessions(teacher, todayOnly ? date : null, todayOnly ? date.plusDays(1) : null,
                classId, status, q));
    }

    public TeacherSchedule schedule(AuthUserSession user, ScheduleTab tab, Integer month, Integer year) {
        UUID teacher = requireTeacher(user, "teacher.schedule.view");
        var today = YearMonth.now(clock);
        var when = YearMonth.of(year == null ? today.getYear() : year, month == null ? today.getMonthValue() : month);
        if (tab == ScheduleTab.OPEN) {
            return new TeacherSchedule(List.of(), training.openClasses(teacher, when.getMonthValue(), when.getYear(),
                    user.permissions().contains("teacher.schedule.request")));
        }
        return new TeacherSchedule(academic.schedule(teacher, when.atDay(1), when.plusMonths(1).atDay(1)), List.of());
    }

    @Transactional
    public Application apply(AuthUserSession user, TeachingRequest request) {
        UUID teacher = requireTeacher(user, "teacher.schedule.request");
        availableClass(request.classId());
        academic.lockTeacherSchedule(teacher);
        if (academic.conflictingSchedule(request.classId(), teacher)) {
            throw new ApiException(CONFLICT, "Lớp này trùng với lịch dạy của bạn. Vui lòng chọn lớp khác.");
        }
        return academic.submit(teacher, request)
                .orElseThrow(() -> new ApiException(CONFLICT, "Bạn đã nộp đơn nhận dạy lớp này."));
    }

    public Syllabus lessons(AuthUserSession user, UUID courseId) {
        requireAcademic(user, "course-content.view");
        sessionLimit(courseId, false);
        return new Syllabus(syllabus.lessons(courseId));
    }

    @Transactional
    public Lesson saveLesson(AuthUserSession user, UUID courseId, UUID id, LessonInput input) {
        requireAcademic(user, "course-content.update");
        int limit = sessionLimit(courseId, true);
        if (input.sessionNumber() > limit) {
            throw new ApiException(BAD_REQUEST, "Khóa học chỉ có " + limit + " buổi.");
        }
        var lessons = syllabus.lessons(courseId);
        if (id != null) {
            if (input.version() == null) throw new ApiException(BAD_REQUEST, "Thiếu phiên bản buổi học.");
            var current = lessons.stream().filter(l -> l.id().equals(id)).findFirst()
                    .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy buổi học trong khóa này."));
            if (current.version() != input.version()) {
                throw new ApiException(CONFLICT, "Buổi học đã được cập nhật. Vui lòng tải lại.");
            }
        }
        if (lessons.stream().anyMatch(l -> l.sessionNumber() == input.sessionNumber() && !l.id().equals(id))) {
            throw new ApiException(CONFLICT, "Số buổi này đã tồn tại trong khóa học.");
        }
        Lesson saved = syllabus.save(courseId, id, input);
        syllabus.syncClassSessions(courseId, saved);
        return saved;
    }

    private int sessionLimit(UUID courseId, boolean lock) {
        return syllabus.sessionLimit(courseId, lock)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy khóa học."));
    }

    private static void requireAcademic(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"ACADEMIC".equals(user.role()) || !"ALL".equals(user.scopeType())
                || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác giáo vụ này.");
        }
    }

    private static UUID requireTeacher(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"TEACHER".equals(user.role()) || !"OWN".equals(user.scopeType())
                || user.employeeId() == null || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác giảng dạy này.");
        }
        return user.employeeId();
    }
}
