package englishcenter.modules.training.repository;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Locale;
import java.util.Optional;
import java.util.TreeSet;
import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.common.pagination.PaginationMeta;
import englishcenter.modules.training.dto.PlacementDtos.*;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PlacementRepository {
    // Trạng thái hiển thị của từng ghi danh thay đổi theo ngày, không phải cập nhật hàng loạt qua đêm.
    private static final String ENROLLMENT_CLASS = """
            JOIN classes c ON c.id=e.class_id
            CROSS JOIN LATERAL (
                SELECT CASE
                    WHEN e.academic_status<>'STUDYING' THEN e.academic_status
                    WHEN c.status='completed' OR c.teaching_status='COMPLETED' OR c.end_date<:today THEN 'COMPLETED'
                    WHEN c.start_date>:today THEN 'ASSIGNED'
                    ELSE 'STUDYING'
                END AS academic_status
            ) learning
            """;

    // Cùng tiêu chí cho Sale, xếp lớp và khả năng thao tác trên hàng đợi.
    // Các biểu thức truyền cho formatted là tên cột hoặc tham số SQL cố định.
    private static final String OTHER_ACTIVE = """
            EXISTS (
                SELECT 1 FROM enrollments other JOIN classes oc ON oc.id=other.class_id
                LEFT JOIN leads ol ON ol.id=other.lead_id
                LEFT JOIN student_profiles os ON os.id=other.student_id
                WHERE other.id IS DISTINCT FROM %s AND other.registration_status='ENROLLED'
                  AND other.academic_status='STUDYING' AND oc.status NOT IN ('completed','cancelled')
                  AND oc.teaching_status<>'COMPLETED' AND (oc.end_date IS NULL OR oc.end_date>=:today)
                  AND (other.student_id=%s OR other.lead_id=%s
                       OR nullif(lower(btrim(%s)),'') IN (lower(btrim(ol.email)),lower(btrim(os.email))))
            )
            """;

    private static final String STUDENT_SELECT = """
            SELECT e.id AS enrollment_id, e.student_id,
                   COALESCE(NULLIF(sp.student_code,''), NULLIF(l.student_code,''), '') AS student_code,
                   COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                   COALESCE(NULLIF(sp.phone,''), NULLIF(l.phone,''), '') AS phone,
                   COALESCE(NULLIF(sp.email,''), NULLIF(l.email,''), '') AS email,
                   e.kind, combo.name AS combo_name,
                   e.class_id, c.class_code, e.course_id, k.name AS course_name,
                   e.branch_id, b.name AS branch_name, learning.academic_status,
                   e.commitment_status AS commitment,
                   (:canTransfer AND e.registration_status='ENROLLED' AND learning.academic_status='ASSIGNED') AS can_reassign,
                   e.version
            FROM enrollments e
            LEFT JOIN course_combos combo ON combo.id=e.combo_id
            """ + ENROLLMENT_CLASS + """
            JOIN courses k ON k.id=e.course_id
            JOIN branches b ON b.id=e.branch_id
            LEFT JOIN student_profiles sp ON sp.id=e.student_id
            LEFT JOIN leads l ON l.id=e.lead_id
            """;

    private static final String QUEUE_SELECT = ("""
            SELECT pq.id AS queue_id, pq.enrollment_id, pq.source_request_id AS request_id,
                   req.version AS request_version, COALESCE(pq.student_id, e.student_id) AS student_id,
                   COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                   COALESCE(NULLIF(sp.phone,''), NULLIF(l.phone,''), '') AS phone,
                   COALESCE(NULLIF(sp.email,''), NULLIF(l.email,''), '') AS email,
                   e.kind, combo.name AS combo_name,
                   pq.queue_type, to_jsonb(req)->>'resume_mode' AS resume_mode,
                   pq.target_course_id, tk.name AS target_course_name,
                   pb.name AS previous_branch, pq.desired_branch_id, db.name AS desired_branch_name,
                   slot_ref.schedule_id,
                   COALESCE(ds.label, NULLIF(concat_ws(' · ', req.desired_schedule_days, req.desired_shift), ''))
                       AS schedule_label,
                   pq.commitment_status AS commitment,
                   (:canApprove AND pq.queue_type='HOLD' AND pq.source_request_id IS NOT NULL
                    AND req.status='PENDING') AS can_approve,
                   (:canPlace AND pq.queue_type<>'HOLD'
                    AND e.registration_status='ENROLLED' AND learning.academic_status<>'STUDYING'
                    AND NOT %s) AS can_place,
                   pq.version
            FROM placement_queue pq
            JOIN enrollments e ON e.id=pq.enrollment_id
            """ + ENROLLMENT_CLASS + """
            LEFT JOIN course_combos combo ON combo.id=e.combo_id
            JOIN courses tk ON tk.id=pq.target_course_id
            JOIN branches pb ON pb.id=e.branch_id
            LEFT JOIN branches db ON db.id=pq.desired_branch_id
            LEFT JOIN student_profiles sp ON sp.id=COALESCE(pq.student_id, e.student_id)
            LEFT JOIN leads l ON l.id=e.lead_id
            LEFT JOIN student_academic_requests req ON req.id=pq.source_request_id
            CROSS JOIN LATERAL (
                SELECT CASE
                    WHEN req.desired_schedule_days IS NOT NULL AND req.desired_shift IS NOT NULL
                        THEN replace(req.desired_schedule_days,'-','') || '-' || replace(req.desired_shift,'h','')
                    WHEN req.desired_schedule_days IS NOT NULL
                        THEN replace(req.desired_schedule_days,'-','')
                    WHEN req.desired_shift IS NOT NULL
                        THEN replace(req.desired_shift,'h',':00')
                    END AS schedule_id
            ) slot_ref
            LEFT JOIN schedule_slots ds ON ds.id=slot_ref.schedule_id
            """).formatted(OTHER_ACTIVE.formatted("e.id", "COALESCE(pq.student_id,e.student_id)",
                    "e.lead_id", "COALESCE(NULLIF(sp.email,''),l.email)"));

    private final JdbcClient jdbc;
    private final Clock clock;

    public PlacementRepository(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public void lockQueueLead(UUID leadId) {
        if (leadId != null) {
            jdbc.sql("SELECT id FROM leads WHERE id=? FOR KEY SHARE").param(leadId).query(UUID.class).single();
        }
    }

    public void lockQueueStudent(UUID studentId) {
        if (studentId != null) {
            jdbc.sql("SELECT id FROM student_profiles WHERE id=? FOR NO KEY UPDATE")
                    .param(studentId).query(UUID.class).single();
        }
    }

    public boolean hasOtherActiveEnrollment(UUID studentId, UUID leadId, String email, UUID excluded, boolean lock) {
        String address = email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
        if (lock) {
            // Hai giao dịch chọn hai lớp khác nhau không cùng khóa dòng lớp. Khóa theo học viên
            // và email cả khi chưa có tài khoản. Truy vấn lại ở lệnh sau để thấy giao dịch vừa chốt.
            var keys = new TreeSet<String>();
            if (studentId != null) keys.add("student:" + studentId);
            if (leadId != null) keys.add("lead:" + leadId);
            if (!address.isBlank()) keys.add("email:" + address);
            for (var key : keys) {
                jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))")
                        .param("enrollment:" + key).query((rs, row) -> true).single();
            }
        }
        return jdbc.sql("SELECT " + OTHER_ACTIVE.formatted(":excluded", ":student", ":lead", ":email"))
                .param("excluded", excluded).param("student", studentId).param("lead", leadId)
                .param("email", address).param("today", LocalDate.now(clock)).query(Boolean.class).single();
    }

    public record QueueState(UUID queueId, UUID enrollmentId, UUID requestId, UUID studentId, UUID leadId,
            UUID fromClassId, UUID sourceCourseId, UUID targetCourseId, String queueType, String resumeMode,
            String commitment, String status, String kind, UUID comboId, UUID ownerSaleUserId,
            int offerVersionSnapshot, String sourceRegistrationStatus, String sourceAcademicStatus,
            String fullName, String email, int version) {}

    public record EnrollmentState(UUID enrollmentId, UUID studentId, UUID leadId, UUID classId, UUID courseId,
            UUID branchId, String registrationStatus, String academicStatus, String commitment,
            String fullName, String email, int version) {}

    public record HoldRequestState(UUID requestId, UUID enrollmentId, UUID studentId, String requestType,
            String status, int version, String enrollmentRegistrationStatus, String enrollmentAcademicStatus,
            String enrollmentCommitment) {}

    public record TargetClass(UUID classId, String classCode, UUID courseId, String courseName,
            long listedTuitionVnd, UUID branchId, String branch, String schedule, String teacher,
            int occupancy, int capacity, boolean recruiting) {}

    public StudentPage students(StudentFilter filter, PageQuery page, boolean canTransfer) {
        var args = new HashMap<String, Object>();
        args.put("today", LocalDate.now(clock));
        args.put("canTransfer", canTransfer);
        String where = " WHERE e.registration_status='ENROLLED'";
        if (filter.status() != null) {
            where += " AND learning.academic_status=:status";
            args.put("status", filter.status().name());
        } else {
            where += " AND learning.academic_status IN ('ASSIGNED','STUDYING','ON_HOLD','STOPPED')";
        }
        if (filter.branchId() != null) {
            where += " AND e.branch_id=:branch";
            args.put("branch", filter.branchId());
        }
        if (filter.q() != null && !filter.q().isBlank()) {
            where += """
                     AND strpos(lower(concat_ws(' ', sp.full_name, l.full_name, sp.phone, l.phone,
                                                sp.email, l.email, sp.student_code, l.student_code,
                                                c.class_code, k.name)), lower(:q))>0
                    """;
            args.put("q", filter.q().strip());
        }
        long total = jdbc.sql("""
                SELECT count(*) FROM enrollments e
                """ + ENROLLMENT_CLASS + """
                JOIN courses k ON k.id=e.course_id
                LEFT JOIN student_profiles sp ON sp.id=e.student_id LEFT JOIN leads l ON l.id=e.lead_id
                """ + where).params(args).query(Long.class).single();
        var request = page.toPageRequest(Sort.by(Sort.Order.desc("registered_at"), Sort.Order.desc("created_at"),
                Sort.Order.asc("id")));
        var items = jdbc.sql(STUDENT_SELECT + where
                + " ORDER BY e.registered_at DESC, e.created_at DESC, e.id LIMIT :size OFFSET :offset")
                .params(args).param("size", request.getPageSize()).param("offset", request.getOffset())
                .query(StudentEnrollment.class).list();
        return new StudentPage(items, total, PaginationMeta.from(new PageImpl<>(items, request, total)));
    }

    public Optional<StudentEnrollment> findStudentEnrollment(UUID enrollmentId, boolean canTransfer) {
        return jdbc.sql(STUDENT_SELECT + " WHERE e.id=:id")
                .param("today", LocalDate.now(clock)).param("canTransfer", canTransfer).param("id", enrollmentId)
                .query(StudentEnrollment.class).optional();
    }

    public QueuePage queue(QueueFilter filter, PageQuery page, boolean canApprove, boolean canPlace) {
        var args = new HashMap<String, Object>();
        args.put("today", LocalDate.now(clock));
        args.put("canApprove", canApprove);
        args.put("canPlace", canPlace);
        String where = " WHERE pq.status='WAITING'";
        if (filter.branchId() != null) {
            where += " AND pq.desired_branch_id=:branch";
            args.put("branch", filter.branchId());
        }
        if (filter.commitment() != null) {
            where += " AND pq.commitment_status=:commitment";
            args.put("commitment", filter.commitment().name());
        }
        if (filter.q() != null && !filter.q().isBlank()) {
            where += """
                     AND strpos(lower(concat_ws(' ', sp.full_name, l.full_name, sp.phone, l.phone,
                                                sp.email, l.email, tk.name)), lower(:q))>0
                    """;
            args.put("q", filter.q().strip());
        }
        long total = jdbc.sql("""
                SELECT count(*) FROM placement_queue pq
                JOIN enrollments e ON e.id=pq.enrollment_id JOIN courses tk ON tk.id=pq.target_course_id
                LEFT JOIN student_profiles sp ON sp.id=COALESCE(pq.student_id, e.student_id)
                LEFT JOIN leads l ON l.id=e.lead_id
                """ + where).params(args).query(Long.class).single();
        var request = page.toPageRequest(Sort.by(Sort.Order.desc("created_at"), Sort.Order.asc("id")));
        var items = jdbc.sql(QUEUE_SELECT + where + " ORDER BY pq.created_at DESC, pq.id LIMIT :size OFFSET :offset")
                .params(args).param("size", request.getPageSize()).param("offset", request.getOffset())
                .query(QueueItem.class).list();
        return new QueuePage(items, total, PaginationMeta.from(new PageImpl<>(items, request, total)));
    }

    public Optional<QueueItem> findQueueItem(UUID queueId, boolean canApprove, boolean canPlace) {
        return jdbc.sql(QUEUE_SELECT + " WHERE pq.id=:id")
                .param("today", LocalDate.now(clock)).param("canApprove", canApprove).param("canPlace", canPlace).param("id", queueId)
                .query(QueueItem.class).optional();
    }

    public Optional<QueueState> loadQueueState(UUID queueId, boolean lock) {
        return jdbc.sql("""
                SELECT pq.id AS queue_id, pq.enrollment_id, pq.source_request_id AS request_id,
                       COALESCE(pq.student_id, e.student_id) AS student_id, e.lead_id,
                       e.class_id AS from_class_id, e.course_id AS source_course_id, pq.target_course_id,
                       pq.queue_type, to_jsonb(req)->>'resume_mode' AS resume_mode,
                       pq.commitment_status AS commitment, pq.status, e.kind, e.combo_id,
                       e.owner_sale_user_id, e.offer_version_snapshot,
                       e.registration_status AS source_registration_status,
                       learning.academic_status AS source_academic_status,
                       COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       COALESCE(NULLIF(sp.email,''), NULLIF(l.email,''), '') AS email,
                       pq.version
                FROM placement_queue pq
                JOIN enrollments e ON e.id=pq.enrollment_id
                """ + ENROLLMENT_CLASS + """
                LEFT JOIN student_profiles sp ON sp.id=COALESCE(pq.student_id, e.student_id)
                LEFT JOIN leads l ON l.id=e.lead_id
                LEFT JOIN student_academic_requests req ON req.id=pq.source_request_id
                WHERE pq.id=:id
                """ + (lock ? " FOR UPDATE OF pq, e" : ""))
                .param("today", LocalDate.now(clock)).param("id", queueId).query(QueueState.class).optional();
    }

    public Optional<EnrollmentState> loadEnrollmentState(UUID enrollmentId, boolean lock) {
        return jdbc.sql("""
                SELECT e.id AS enrollment_id, e.student_id, e.lead_id, e.class_id, e.course_id, e.branch_id,
                       e.registration_status, learning.academic_status, e.commitment_status AS commitment,
                       COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       COALESCE(NULLIF(sp.email,''), NULLIF(l.email,''), '') AS email,
                       e.version
                FROM enrollments e
                """ + ENROLLMENT_CLASS + """
                LEFT JOIN student_profiles sp ON sp.id=e.student_id
                LEFT JOIN leads l ON l.id=e.lead_id
                WHERE e.id=:id
                """ + (lock ? " FOR UPDATE OF e" : ""))
                .param("today", LocalDate.now(clock)).param("id", enrollmentId).query(EnrollmentState.class).optional();
    }

    public int updateQueueCommitment(UUID queueId, QueueCommitment commitment, int version) {
        return jdbc.sql("""
                UPDATE placement_queue SET commitment_status=?, version=version+1
                WHERE id=? AND status='WAITING' AND version=?
                """).params(commitment.name(), queueId, version).update();
    }

    public Optional<HoldRequestState> lockHoldRequest(UUID requestId) {
        return jdbc.sql("""
                SELECT r.id AS request_id, r.enrollment_id, COALESCE(r.student_id, e.student_id) AS student_id,
                       r.request_type, r.status, r.version,
                       e.registration_status AS enrollment_registration_status,
                       e.academic_status AS enrollment_academic_status,
                       e.commitment_status AS enrollment_commitment
                FROM student_academic_requests r
                JOIN enrollments e ON e.id=r.enrollment_id
                WHERE r.id=? FOR UPDATE OF r, e
                """).param(requestId).query(HoldRequestState.class).optional();
    }

    public Optional<String> lockQueueCommitmentByRequest(UUID requestId) {
        return jdbc.sql("""
                SELECT commitment_status FROM placement_queue
                WHERE source_request_id=? AND status='WAITING' FOR UPDATE
                """).param(requestId).query(String.class).optional();
    }

    public int approveHoldRequest(UUID requestId, UUID reviewerId, String note, int version) {
        return jdbc.sql("""
                UPDATE student_academic_requests
                SET status='APPROVED', reviewed_by_user_id=?, reviewed_at=now(),
                    resolution_note=?, version=version+1
                WHERE id=? AND status='PENDING' AND version=?
                """).params(reviewerId, note == null ? "" : note.strip(), requestId, version).update();
    }

    public void setEnrollmentOnHold(UUID enrollmentId, String commitment) {
        jdbc.sql("""
                UPDATE enrollments SET academic_status='ON_HOLD', commitment_status=?, version=version+1
                WHERE id=?
                """).params(commitment, enrollmentId).update();
    }

    public void resolveQueueByRequest(UUID requestId) {
        jdbc.sql("""
                UPDATE placement_queue SET status='RESOLVED', version=version+1
                WHERE source_request_id=? AND status='WAITING'
                """).param(requestId).update();
    }

    public void syncStudentHoldStatus(UUID studentId) {
        jdbc.sql("""
                UPDATE student_profiles SET learning_status='ON_HOLD', version=version+1
                WHERE id=? AND NOT EXISTS (
                    SELECT 1 FROM enrollments
                    WHERE student_id=? AND registration_status='ENROLLED' AND academic_status='STUDYING'
                )
                """).params(studentId, studentId).update();
    }

    public Optional<TargetClass> targetClass(UUID classId, boolean lock) {
        if (lock && jdbc.sql("SELECT id FROM classes WHERE id=? FOR UPDATE")
                .param(classId).query(UUID.class).optional().isEmpty()) {
            return Optional.empty();
        }
        return jdbc.sql("""
                SELECT c.id AS class_id, c.class_code, c.course_id, k.name AS course_name,
                       k.listed_tuition_vnd, c.branch_id, b.name AS branch, s.label AS schedule,
                       u.full_name AS teacher,
                       (SELECT count(*)::int FROM enrollments e
                        WHERE e.class_id=c.id AND e.registration_status='ENROLLED') AS occupancy,
                       c.capacity,
                       (c.approval_status='APPROVED' AND c.recruitment_status='OPEN'
                        AND c.status NOT IN ('completed','cancelled') AND c.teaching_status<>'COMPLETED'
                        AND (c.end_date IS NULL OR c.end_date>=?)
                        AND k.status='ACTIVE' AND b.is_active AND s.is_active) AS recruiting
                FROM classes c
                JOIN courses k ON k.id=c.course_id
                JOIN branches b ON b.id=c.branch_id
                JOIN schedule_slots s ON s.id=c.schedule_slot_id
                LEFT JOIN employee_profiles t ON t.id=c.teacher_id
                LEFT JOIN user_accounts u ON u.id=t.user_id
                WHERE c.id=?
                """).params(LocalDate.now(clock), classId).query(TargetClass.class).optional();
    }

    public void closeSourceEnrollmentIfActive(UUID enrollmentId, LocalDate today) {
        // Trước khai giảng, giữ lịch sử chuyển lớp và giải phóng chỗ của lượt ghi danh cũ.
        jdbc.sql("""
                UPDATE enrollments e
                SET academic_status=CASE WHEN c.start_date>:today THEN 'TRANSFERRED' ELSE 'COMPLETED' END,
                    registration_status=CASE WHEN c.start_date>:today THEN 'CANCELLED' ELSE e.registration_status END,
                    ended_at=COALESCE(e.ended_at, now()), version=e.version+1
                FROM classes c WHERE c.id=e.class_id AND e.id=:id AND e.registration_status='ENROLLED'
                    AND e.academic_status IN ('STUDYING','ON_HOLD')
                """).param("id", enrollmentId).param("today", today).update();
    }

    public void insertPlacedEnrollment(UUID newId, QueueState queue, TargetClass target, long feeVnd, LocalDate today) {
        jdbc.sql("""
                INSERT INTO enrollments(id, enrollment_code, lead_id, student_id, class_id, course_id, branch_id,
                    kind, combo_id, owner_sale_user_id, previous_enrollment_id, commitment_status,
                    agreed_tuition_vnd, offer_version_snapshot, registration_status, academic_status, registered_at)
                VALUES (:id,:code,:lead,:student,:classId,:course,:branch,:kind,:combo,:owner,:prev,:commitment,
                    :fee,:offer,'ENROLLED','STUDYING',:today)
                """).param("id", newId).param("code", "PLC-" + newId).param("lead", queue.leadId())
                .param("student", queue.studentId()).param("classId", target.classId())
                .param("course", queue.targetCourseId()).param("branch", target.branchId())
                .param("kind", queue.kind()).param("combo", queue.comboId())
                .param("owner", queue.ownerSaleUserId()).param("prev", queue.enrollmentId())
                .param("commitment", queue.commitment()).param("fee", feeVnd)
                .param("offer", queue.offerVersionSnapshot()).param("today", today).update();
    }

    public void resolveQueuePlacement(UUID queueId, UUID resolvedEnrollmentId) {
        jdbc.sql("""
                UPDATE placement_queue SET status='RESOLVED', resolved_enrollment_id=?, version=version+1
                WHERE id=? AND status='WAITING'
                """).params(resolvedEnrollmentId, queueId).update();
    }

    public void completeAcademicRequest(UUID requestId, UUID reviewerId) {
        jdbc.sql("""
                UPDATE student_academic_requests
                SET status='COMPLETED', reviewed_by_user_id=COALESCE(reviewed_by_user_id, ?),
                    reviewed_at=COALESCE(reviewed_at, now()), version=version+1
                WHERE id=? AND status IN ('PENDING','APPROVED')
                """).params(reviewerId, requestId).update();
    }

    public void syncStudentStudying(UUID studentId, UUID branchId) {
        jdbc.sql("""
                UPDATE student_profiles SET learning_status='STUDYING', branch_id=?, version=version+1
                WHERE id=?
                """).params(branchId, studentId).update();
    }

    public boolean transferEnrollment(UUID enrollmentId, UUID toClassId, UUID toBranchId) {
        return jdbc.sql("""
                UPDATE enrollments e SET class_id=?, branch_id=?, version=e.version+1
                FROM classes c WHERE e.id=? AND c.id=e.class_id AND c.start_date>?
                    AND e.registration_status='ENROLLED' AND e.academic_status='STUDYING'
                """).params(toClassId, toBranchId, enrollmentId, LocalDate.now(clock)).update() == 1;
    }

    public void recordTransferHistory(UUID enrollmentId, UUID studentId, UUID courseId, UUID fromClassId,
            UUID toClassId, String reason, UUID actorUserId) {
        jdbc.sql("""
                INSERT INTO class_transfer_history(enrollment_id, student_id, course_id, from_class_id,
                    to_class_id, reason, transferred_by_user_id)
                VALUES (?,?,?,?,?,?,?)
                """).params(enrollmentId, studentId, courseId, fromClassId, toClassId,
                        reason == null ? "" : reason.strip(), actorUserId).update();
    }
}
