package englishcenter.modules.training.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.training.dto.PlacementDtos.*;
import englishcenter.modules.training.repository.PlacementKeys;
import englishcenter.modules.training.repository.PlacementRepository;
import englishcenter.security.authentication.TokenSecrets;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Công] Phase 08 · Nghiệp vụ Giáo vụ quản lý học viên, hàng đợi xếp lớp, cam kết, duyệt bảo lưu và chuyển lớp (API #114–120).
@Service
@Transactional(readOnly = true)
public class PlacementService {
    private final PlacementRepository placements;
    private final PlacementKeys keys;
    private final ObjectMapper json;
    private final Clock clock;

    public PlacementService(PlacementRepository placements, PlacementKeys keys, ObjectMapper json, Clock clock) {
        this.placements = placements;
        this.keys = keys;
        this.json = json;
        this.clock = clock;
    }

    // [Dùng chung Sale & Giáo vụ | Công] Chặn đăng ký/xếp lớp trùng khi học viên đang giữ chỗ hoặc đang học lớp khác.
    public void requireAvailable(UUID studentId, UUID leadId, String email, UUID excluded, boolean lock) {
        if (placements.hasOtherActiveEnrollment(studentId, leadId, email, excluded, lock)) {
            throw new ApiException(CONFLICT, "Học viên đã được xếp lớp hoặc đang học. Chưa thể đăng ký thêm khóa học.");
        }
    }

    // [#114 | Công] Tra cứu danh sách học viên có phân trang (trạng thái ASSIGNED/STUDYING/ON_HOLD/STOPPED tính theo ngày VN).
    public StudentPage students(AuthUserSession user, StudentFilter filter, PageQuery page) {
        requireAcademic(user, "students.view");
        return placements.students(filter, page, user.permissions().contains("classes.transfer_students"));
    }

    // [#115 | Công] Tra cứu hàng đợi xếp lớp (NEW/CONTINUE/RETAKE/RETURN/HOLD) và yêu cầu bảo lưu chờ duyệt.
    public QueuePage queue(AuthUserSession user, QueueFilter filter, PageQuery page) {
        requireAcademic(user, "class-placement.view");
        return placements.queue(filter, page, user.permissions().contains("student-status.manage"),
                user.permissions().contains("class-placement.assign"));
    }

    // [#116 | Công] Cập nhật trạng thái cam kết đầu ra (VALID/LOST) trên hồ sơ hàng đợi WAITING có kiểm tra version.
    @Transactional
    public QueueItem updateCommitment(AuthUserSession user, UUID queueId, UpdateCommitmentRequest input) {
        requireAcademic(user, "class-placement.assign");
        var state = placements.loadQueueState(queueId, true)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy hồ sơ hàng đợi xếp lớp."));
        if (!"WAITING".equals(state.status())) {
            throw new ApiException(CONFLICT, "Hồ sơ hàng đợi đã được xử lý.");
        }
        if (state.version() != input.version()
                || placements.updateQueueCommitment(queueId, input.commitment(), input.version()) != 1) {
            throw new ApiException(CONFLICT, "Hồ sơ hàng đợi đã thay đổi. Vui lòng tải lại.");
        }
        return placements.findQueueItem(queueId, user.permissions().contains("student-status.manage"), true)
                .orElseThrow();
    }

    // [#117 | Công] Duyệt yêu cầu bảo lưu (APPROVE_HOLD): kiểm tra version và đồng bộ ON_HOLD sang enrollments, placement_queue, student_profiles.
    @Transactional
    public HoldResult resolveHold(AuthUserSession user, UUID requestId, ResolveHoldRequest input) {
        requireAcademic(user, "student-status.manage");
        var state = placements.lockHoldRequest(requestId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy yêu cầu bảo lưu."));
        if (!"HOLD".equals(state.requestType()) || !"PENDING".equals(state.status())) {
            throw new ApiException(CONFLICT, "Yêu cầu bảo lưu không còn ở trạng thái chờ duyệt.");
        }
        if (state.version() != input.version()) {
            throw new ApiException(CONFLICT, "Yêu cầu bảo lưu đã thay đổi. Vui lòng tải lại.");
        }
        if (!"ENROLLED".equals(state.enrollmentRegistrationStatus())
                || !"STUDYING".equals(state.enrollmentAcademicStatus())) {
            throw new ApiException(CONFLICT, "Học viên không còn ở trạng thái đang học để duyệt bảo lưu.");
        }
        String effectiveCommitment = placements.lockQueueCommitmentByRequest(requestId)
                .orElse(state.enrollmentCommitment());
        if (placements.approveHoldRequest(requestId, user.userId(), input.resolutionNote(), input.version()) != 1) {
            throw new ApiException(CONFLICT, "Yêu cầu bảo lưu đã thay đổi. Vui lòng tải lại.");
        }
        placements.setEnrollmentOnHold(state.enrollmentId(), effectiveCommitment);
        placements.resolveQueueByRequest(requestId);
        if (state.studentId() != null) {
            placements.syncStudentHoldStatus(state.studentId());
        }
        return new HoldResult("ON_HOLD");
    }

    // [#118 | Công] Xem trước thông tin xếp lớp từ hàng đợi (tính phí học lại nếu RETAKE/RETURN+REPEAT và mất cam kết) hoặc chuyển lớp.
    public PlacementPreview preview(AuthUserSession user, PlacementPreviewRequest input) {
        boolean hasQueue = input.queueId() != null;
        boolean hasEnrollment = input.enrollmentId() != null;
        if (hasQueue == hasEnrollment) {
            throw new ApiException(BAD_REQUEST, "Cần cung cấp đúng một trong hai mã: queueId hoặc enrollmentId.");
        }
        if (hasQueue) {
            requireAcademic(user, "class-placement.assign");
            var queue = placements.loadQueueState(input.queueId(), false)
                    .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy hồ sơ hàng đợi xếp lớp."));
            var target = requireTargetClass(input.targetClassId(), false);
            validateQueuePlacement(queue, target);
            requireAvailable(queue.studentId(), queue.leadId(), queue.email(), queue.enrollmentId(), false);
            return new PlacementPreview(queue.fullName(), queue.email(), target.classCode(), queue.fromClassId(),
                    target.courseName(), target.branch(), target.schedule(), target.occupancy(), target.teacher(),
                    queue.commitment(), retakeFee(queue, target), queue.version());
        }
        requireAcademic(user, "classes.transfer_students");
        var enrollment = placements.loadEnrollmentState(input.enrollmentId(), false)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy hồ sơ ghi danh của học viên."));
        var target = requireTargetClass(input.targetClassId(), false);
        validateTransfer(enrollment, target);
        return new PlacementPreview(enrollment.fullName(), enrollment.email(), target.classCode(),
                enrollment.classId(), target.courseName(), target.branch(), target.schedule(), target.occupancy(),
                target.teacher(), enrollment.commitment(), 0L, enrollment.version());
    }

    // [#119 | Công] Xác nhận xếp lớp từ hàng đợi (Idempotency-Key, khóa lớp kiểm tra sĩ số, đóng ghi danh cũ và tạo ghi danh mới).
    @Transactional
    public StudentEnrollment confirmPlacement(AuthUserSession user, PlacementConfirmRequest input, String key) {
        requireAcademic(user, "class-placement.assign");
        if (key != null) {
            if (key.isBlank()) throw new ApiException(BAD_REQUEST, "Idempotency-Key không được để trống.");
            String hash = TokenSecrets.hash(json.writeValueAsString(input));
            var replay = keys.reserve(user.userId(), key, hash, OffsetDateTime.now(clock));
            if (replay.isPresent()) {
                if (!hash.equals(replay.get().hash())) {
                    throw new ApiException(CONFLICT, "Idempotency-Key đã dùng cho yêu cầu xếp lớp khác.");
                }
                return replay.get().response();
            }
        }
        var queue = placements.loadQueueState(input.queueId(), true)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy hồ sơ hàng đợi xếp lớp."));
        if (queue.version() != input.version()) {
            throw new ApiException(CONFLICT, "Thông tin xếp lớp đã thay đổi. Vui lòng tải lại.");
        }
        // Cùng thứ tự với Sale. Giữ khóa cần cho khóa ngoại và cập nhật hồ sơ trước khóa ghi danh.
        placements.lockQueueLead(queue.leadId());
        var target = requireTargetClass(input.targetClassId(), true);
        validateQueuePlacement(queue, target);
        placements.lockQueueStudent(queue.studentId());
        requireAvailable(queue.studentId(), queue.leadId(), queue.email(), queue.enrollmentId(), true);

        long feeVnd = retakeFee(queue, target);
        UUID newEnrollmentId = UUID.randomUUID();
        LocalDate today = LocalDate.now(clock);
        placements.closeSourceEnrollmentIfActive(queue.enrollmentId(), today);
        try {
            placements.insertPlacedEnrollment(newEnrollmentId, queue, target, feeVnd, today);
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Học viên đã có trong lớp này.");
        }
        placements.resolveQueuePlacement(queue.queueId(), newEnrollmentId);
        if (queue.requestId() != null) {
            placements.completeAcademicRequest(queue.requestId(), user.userId());
        }
        if (queue.studentId() != null) {
            placements.syncStudentStudying(queue.studentId(), target.branchId());
        }
        var created = placements.findStudentEnrollment(newEnrollmentId,
                user.permissions().contains("classes.transfer_students")).orElseThrow();
        if (key != null) keys.complete(user.userId(), key, created);
        return created;
    }

    // [#120 | Công] Xếp lại/chuyển lớp cho học viên Đã xếp trước ngày khai giảng và ghi lịch sử class_transfer_history.
    @Transactional
    public StudentEnrollment transfer(AuthUserSession user, ClassTransferRequest input) {
        requireAcademic(user, "classes.transfer_students");
        if (input.fromClassId().equals(input.toClassId())) {
            throw new ApiException(BAD_REQUEST, "Lớp chuyển đến phải khác lớp hiện tại.");
        }
        var enrollment = placements.loadEnrollmentState(input.enrollmentId(), true)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy hồ sơ ghi danh của học viên."));
        if (!enrollment.classId().equals(input.fromClassId()) || enrollment.version() != input.version()) {
            throw new ApiException(CONFLICT, "Thông tin lớp học của học viên đã thay đổi. Vui lòng tải lại.");
        }
        var target = requireTargetClass(input.toClassId(), true);
        validateTransfer(enrollment, target);

        try {
            if (!placements.transferEnrollment(enrollment.enrollmentId(), target.classId(), target.branchId())) {
                throw new ApiException(CONFLICT, "Không thể xếp lại lớp từ ngày khai giảng.");
            }
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Học viên đã có trong lớp chuyển đến.");
        }
        placements.recordTransferHistory(enrollment.enrollmentId(), enrollment.studentId(), enrollment.courseId(),
                enrollment.classId(), target.classId(), input.reason(), user.userId());
        if (enrollment.studentId() != null) {
            placements.syncStudentStudying(enrollment.studentId(), target.branchId());
        }
        return placements.findStudentEnrollment(enrollment.enrollmentId(), true).orElseThrow();
    }

    private PlacementRepository.TargetClass requireTargetClass(UUID classId, boolean lock) {
        return placements.targetClass(classId, lock)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy lớp học đã chọn."));
    }

    private static void validateQueuePlacement(PlacementRepository.QueueState queue,
            PlacementRepository.TargetClass target) {
        if (!"WAITING".equals(queue.status())) {
            throw new ApiException(CONFLICT, "Hồ sơ hàng đợi đã được xử lý.");
        }
        if ("HOLD".equals(queue.queueType())) {
            throw new ApiException(BAD_REQUEST, "Yêu cầu bảo lưu không thể thực hiện xếp lớp trực tiếp.");
        }
        if (!"ENROLLED".equals(queue.sourceRegistrationStatus())) {
            throw new ApiException(CONFLICT, "Ghi danh nguồn đã bị hủy.");
        }
        if ("STUDYING".equals(queue.sourceAcademicStatus())) {
            throw new ApiException(CONFLICT, "Học viên đang học. Chỉ có thể xếp lớp mới sau khi kết thúc khóa.");
        }
        if (target.classId().equals(queue.fromClassId()) || !target.courseId().equals(queue.targetCourseId())) {
            throw new ApiException(BAD_REQUEST, "Chọn lớp khác lớp cũ và đúng khóa học mong muốn.");
        }
        if (!target.recruiting() || target.occupancy() >= target.capacity()) {
            throw new ApiException(CONFLICT, "Lớp chưa mở tuyển sinh hoặc đã hết chỗ.");
        }
    }

    private static void validateTransfer(PlacementRepository.EnrollmentState enrollment,
            PlacementRepository.TargetClass target) {
        if (!"ENROLLED".equals(enrollment.registrationStatus())
                || !"ASSIGNED".equals(enrollment.academicStatus())) {
            throw new ApiException(CONFLICT, "Chỉ có thể xếp lại lớp cho học viên ở trạng thái Đã xếp, trước ngày khai giảng.");
        }
        if (target.classId().equals(enrollment.classId()) || !target.courseId().equals(enrollment.courseId())) {
            throw new ApiException(BAD_REQUEST, "Chọn lớp khác lớp hiện tại và thuộc cùng khóa học.");
        }
        if (!target.recruiting() || target.occupancy() >= target.capacity()) {
            throw new ApiException(CONFLICT, "Lớp chưa mở tuyển sinh hoặc đã hết chỗ.");
        }
    }

    // Tính phí học lại: mất giá niêm yết nếu học lại (RETAKE hoặc RETURN+REPEAT) kèm mất cam kết (LOST), ngược lại 0đ.
    private static long retakeFee(PlacementRepository.QueueState queue, PlacementRepository.TargetClass target) {
        boolean isRetake = "RETAKE".equals(queue.queueType())
                || ("RETURN".equals(queue.queueType()) && "REPEAT".equals(queue.resumeMode()));
        return isRetake && "LOST".equals(queue.commitment()) ? target.listedTuitionVnd() : 0L;
    }

    private static void requireAcademic(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"ACADEMIC".equals(user.role()) || !"ALL".equals(user.scopeType())
                || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác giáo vụ này.");
        }
    }
}
