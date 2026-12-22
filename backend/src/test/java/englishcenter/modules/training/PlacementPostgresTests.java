package englishcenter.modules.training;

import java.sql.DriverManager;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.sales.dto.RegistrationDtos.Kind;
import englishcenter.modules.sales.dto.RegistrationDtos.RegistrationRequest;
import englishcenter.modules.sales.repository.RegistrationRepository;
import englishcenter.modules.sales.service.RegistrationService;
import englishcenter.modules.training.dto.PlacementDtos.*;
import englishcenter.modules.training.repository.PlacementRepository;
import englishcenter.modules.training.service.PlacementService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@EnabledIfEnvironmentVariable(named = "TRAINING_TEST_DB_URL", matches = "jdbc:postgresql:.*")
class PlacementPostgresTests {
    @Test
    void assignmentEndsAtMidnightInVietnamEvenWhenPreviewWasOpenedEarlier() throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("TRAINING_TEST_DB_URL"))) {
            var db = JdbcClient.create(new SingleConnectionDataSource(connection, true));
            db.sql("""
                    CREATE TEMP TABLE classes (id uuid, class_code text, start_date date, end_date date,
                        status text, teaching_status text, course_id uuid, branch_id uuid, capacity int,
                        approval_status text, recruitment_status text, schedule_slot_id text, teacher_id uuid);
                    CREATE TEMP TABLE enrollments (id uuid, class_id uuid, academic_status text,
                        registration_status text, student_id uuid, lead_id uuid, combo_id uuid, kind text,
                        branch_id uuid, course_id uuid, commitment_status text, registered_at date, created_at date, version int);
                    CREATE TEMP TABLE courses (id uuid, name text, listed_tuition_vnd bigint, status text);
                    CREATE TEMP TABLE branches (id uuid, name text, is_active boolean);
                    CREATE TEMP TABLE course_combos (id uuid, name text);
                    CREATE TEMP TABLE student_profiles (id uuid, student_code text, full_name text, email text, phone text);
                    CREATE TEMP TABLE leads (LIKE student_profiles);
                    CREATE TEMP TABLE schedule_slots (id text, label text, is_active boolean);
                    CREATE TEMP TABLE employee_profiles (id uuid, user_id uuid);
                    CREATE TEMP TABLE user_accounts (id uuid, full_name text);
                    """).update();
            UUID id = UUID.randomUUID(), destination = UUID.randomUUID();
            db.sql("INSERT INTO courses VALUES (?, 'Course', 0, 'ACTIVE')").param(id).update();
            db.sql("INSERT INTO branches VALUES (?, 'Branch', true)").param(id).update();
            db.sql("INSERT INTO schedule_slots VALUES ('s', 'Slot', true)").update();
            var start = LocalDate.of(2026, 12, 17);
            for (UUID classroom : List.of(id, destination)) {
                db.sql("""
                        INSERT INTO classes VALUES (?, 'Test', ?, ?, 'open', 'UPCOMING', ?, ?, 10,
                            'APPROVED', 'OPEN', 's', null)
                        """).params(classroom, classroom.equals(id) ? start : start.plusDays(3),
                                start.plusDays(30), id, id).update();
            }
            db.sql("""
                    INSERT INTO enrollments VALUES (?, ?, 'STUDYING', 'ENROLLED', null, null, null,
                        'SINGLE', ?, ?, 'VALID', current_date, current_date, 1)
                    """).params(id, id, id, id).update();
            addQueueAndSalesFixture(db, id);
            var zone = ZoneId.of("Asia/Ho_Chi_Minh");
            var midnight = start.atStartOfDay(zone).toInstant();
            var before = Clock.fixed(midnight.minusSeconds(1), zone);
            var repository = new PlacementRepository(db, before);
            assertThat(new RegistrationRepository(db, before).find(id, id, false).orElseThrow().canChangeClass()).isTrue();
            assertThat(repository.findQueueItem(id, false, true).orElseThrow().canPlace()).isTrue();
            var assigned = new StudentFilter(AcademicStatus.ASSIGNED, null, null);
            var studying = new StudentFilter(AcademicStatus.STUDYING, null, null);
            var page = new PageQuery(1, 10);
            var student = repository.students(assigned, page, true).items().getFirst();
            assertThat(student.academicStatus()).isEqualTo("ASSIGNED");
            assertThat(student.canReassign()).isTrue();
            assertThat(repository.findStudentEnrollment(id, false).orElseThrow().canReassign()).isFalse();
            assertThat(repository.students(studying, page, true).total()).isZero();
            var user = new AuthUserSession(id, null, id, "", "", "", "", "STAFF", "STAFF", "ACADEMIC",
                    "ALL", null, List.of("classes.transfer_students", "class-placement.assign"), "", false);
            var preview = new PlacementPreviewRequest(null, id, destination);
            var prior = new PlacementService(repository, null, null, before).preview(user, preview);
            for (int days : new int[]{0, 30, 31}) {
                var now = Clock.fixed(start.plusDays(days).atStartOfDay(zone).toInstant(), zone);
                var repo = new PlacementRepository(db, now);
                var service = new PlacementService(repo, null, null, now);
                assertThat(repo.students(assigned, page, true).total()).isZero();
                assertThat(repo.students(studying, page, true).total()).isEqualTo(days > 30 ? 0 : 1);
                var current = repo.findStudentEnrollment(id, true).orElseThrow();
                assertThat(current.academicStatus()).isEqualTo(days > 30 ? "COMPLETED" : "STUDYING");
                assertThat(current.canReassign()).isFalse();
                assertThatThrownBy(() -> service.preview(user, preview)).isInstanceOf(ApiException.class);
                var transfer = new ClassTransferRequest(id, id, destination, "", prior.version());
                assertThatThrownBy(() -> service.transfer(user, transfer)).isInstanceOf(ApiException.class);
                assertThat(repo.transferEnrollment(id, destination, id)).isFalse();
                assertThat(repo.findQueueItem(id, false, true).orElseThrow().canPlace()).isEqualTo(days > 30);
                if (days <= 30) {
                    var confirm = new PlacementConfirmRequest(id, destination, 1);
                    assertThatThrownBy(() -> service.confirmPlacement(user, confirm, null))
                            .isInstanceOf(ApiException.class).hasMessageContaining("đang học");
                }
                var registrations = new RegistrationRepository(db, now);
                assertThat(registrations.find(id, id, false).orElseThrow().canChangeClass()).isFalse();
                var sales = new RegistrationService(registrations, null, null, null, null, null, null, now, null, service);
                var owner = new AuthUserSession(id, null, id, "", "", "", "", "STAFF", "STAFF", "SALES",
                        "OWN", null, List.of("sales.registrations.update"), "", false);
                var change = new RegistrationRequest(id, Kind.SINGLE, id, null, destination, null, 1, 1,
                        null, null, null, null, null, null, null, null);
                assertThatThrownBy(() -> sales.update(owner, id, change))
                        .isInstanceOf(ApiException.class).hasMessageContaining("khai giảng");
            }
            assertThat(repository.transferEnrollment(id, destination, id)).isTrue();
            db.sql("UPDATE enrollments SET academic_status='COMPLETED', class_id=? WHERE id=?").params(id, id).update();
            db.sql("""
                    INSERT INTO enrollments(id, class_id, lead_id, academic_status, registration_status)
                    VALUES (?, ?, ?, 'STUDYING', 'ENROLLED')
                    """).params(UUID.randomUUID(), destination, id).update();
            var placement = new PlacementService(repository, null, null, before);
            assertThat(repository.findQueueItem(id, false, true).orElseThrow().canPlace()).isFalse();
            assertThatThrownBy(() -> placement.preview(user, new PlacementPreviewRequest(id, null, destination)))
                    .isInstanceOf(ApiException.class).hasMessageContaining("đã được xếp lớp");
            assertThatThrownBy(() -> placement.confirmPlacement(user, new PlacementConfirmRequest(id, destination, 1), null))
                    .isInstanceOf(ApiException.class).hasMessageContaining("đã được xếp lớp");
        }
    }

    private void addQueueAndSalesFixture(JdbcClient db, UUID id) {
        db.sql("""
                ALTER TABLE enrollments ADD COLUMN owner_sale_user_id uuid, ADD COLUMN enrollment_code text,
                    ADD COLUMN offer_version_snapshot int DEFAULT 1, ADD COLUMN agreed_tuition_vnd bigint DEFAULT 0,
                    ADD COLUMN payment_method text;
                CREATE TEMP TABLE tuition_receipts (enrollment_id uuid);
                ALTER TABLE student_profiles ADD COLUMN user_id uuid;
                ALTER TABLE user_accounts ADD COLUMN account_type text, ADD COLUMN username text;
                CREATE TEMP TABLE placement_queue (id uuid, enrollment_id uuid, student_id uuid,
                    source_request_id uuid, target_course_id uuid, desired_branch_id uuid,
                    queue_type text, commitment_status text, status text, version int);
                CREATE TEMP TABLE student_academic_requests (id uuid, status text, desired_shift text,
                    desired_schedule_days text, version int);
                """).update();
        db.sql("INSERT INTO leads(id, full_name) VALUES (?, 'Test')").param(id).update();
        db.sql("UPDATE enrollments SET lead_id=?, owner_sale_user_id=? WHERE id=?").params(id, id, id).update();
        db.sql("""
                INSERT INTO placement_queue(id, enrollment_id, target_course_id, queue_type, commitment_status, status, version)
                VALUES (?, ?, ?, 'RETAKE', 'VALID', 'WAITING', 1)
                """).params(id, id, id).update();
    }

    @Test
    void releasesFutureSeatWithoutMarkingItCompleted() throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("TRAINING_TEST_DB_URL"))) {
            var db = JdbcClient.create(new SingleConnectionDataSource(connection, true));
            db.sql("CREATE TEMP TABLE classes (id uuid, start_date date)").update();
            db.sql("""
                    CREATE TEMP TABLE enrollments (id uuid, class_id uuid, academic_status text,
                        registration_status text, ended_at timestamptz, version int)
                    """).update();
            var repository = new PlacementRepository(db, Clock.systemUTC());
            var today = LocalDate.of(2026, 12, 17);
            for (var start : new LocalDate[]{today.plusDays(11), today.minusMonths(3)}) {
                UUID id = UUID.randomUUID();
                db.sql("INSERT INTO classes VALUES (?,?)").params(id, start).update();
                db.sql("INSERT INTO enrollments VALUES (?,?,'STUDYING','ENROLLED',null,1)").params(id, id).update();
                repository.closeSourceEnrollmentIfActive(id, today);
                repository.closeSourceEnrollmentIfActive(id, today);
                var status = db.sql("""
                        SELECT academic_status || '/' || registration_status FROM enrollments
                        WHERE id=? AND ended_at IS NOT NULL AND version=2
                        """).param(id).query(String.class).single();
                assertThat(status).isEqualTo(start.isAfter(today) ? "TRANSFERRED/CANCELLED" : "COMPLETED/ENROLLED");
            }
        }
    }
}
