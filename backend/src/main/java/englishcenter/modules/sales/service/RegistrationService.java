package englishcenter.modules.sales.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.courses.service.CourseService;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.iam.service.StudentLinkService;
import englishcenter.modules.promotions.repository.PromotionRepository.Customer;
import englishcenter.modules.promotions.repository.PromotionRepository.Product;
import englishcenter.modules.promotions.service.PromotionPricing;
import englishcenter.modules.sales.dto.LeadDtos.Lead;
import englishcenter.modules.sales.dto.RegistrationDtos.*;
import englishcenter.modules.sales.repository.RegistrationKeys;
import englishcenter.modules.sales.repository.RegistrationRepository;
import englishcenter.modules.training.dto.TrainingDtos.ClassFilter;
import englishcenter.modules.training.dto.TrainingDtos.RegistrationClass;
import englishcenter.modules.training.service.PlacementService;
import englishcenter.modules.training.service.TrainingService;
import englishcenter.security.authentication.TokenSecrets;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Công] Phase 06 · Xử lý nghiệp vụ ghi danh khóa lẻ/combo của Sale: chọn ưu đãi, xem trước, chốt giá, cập nhật và hủy (API #101–107).
@Service
@Transactional(readOnly = true)
public class RegistrationService {
    private final RegistrationRepository registrations;
    private final RegistrationKeys keys;
    private final LeadService leads;
    private final CourseService courses;
    private final TrainingService training;
    private final StudentLinkService students;
    private final ObjectMapper json;
    private final Clock clock;
    private final PromotionPricing pricing;
    private final PlacementService placements;

    public RegistrationService(RegistrationRepository registrations, RegistrationKeys keys, LeadService leads,
            CourseService courses, TrainingService training, StudentLinkService students, ObjectMapper json, Clock clock,
            PromotionPricing pricing, PlacementService placements) {
        this.placements = placements;
        this.pricing = pricing;
        this.registrations = registrations;
        this.keys = keys;
        this.leads = leads;
        this.courses = courses;
        this.training = training;
        this.students = students;
        this.json = json;
        this.clock = clock;
    }

    // [#101 | Công] Lấy danh sách khóa lẻ/combo đang mở bán; nếu truyền leadId thì kiểm tra điều kiện ghi danh và trả các ưu đãi phù hợp.
    public Options options(AuthUserSession user, Kind kind, UUID courseId, UUID comboId,
                           UUID leadId, UUID registrationId) {
        SalesAccess.require(user, "sales.courses.view", "sales.registrations.create");
        UUID selected = productId(kind, courseId, comboId);
        Lead lead = null;
        UUID studentId = null;
        if (leadId != null) {
            SalesAccess.require(user, registrationId == null ? "sales.registrations.create" : "sales.registrations.update");
            if (registrationId != null) active(user, registrationId, false);
            lead = leads.mine(user, leadId, false);
            studentId = students.resolve(lead.linkedStudentId(), lead.email(), false).studentId();
            placements.requireAvailable(studentId, leadId, lead.email(), registrationId, false);
        }
        var products = courses.registrationOffers(kind == Kind.COMBO);
        if (selected == null) return Options.of(products, null, List.of());
        var offer = products.stream().filter(p -> selected.equals(p.id())).findFirst()
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy khóa học hoặc combo đang mở."));
        if (lead == null) return Options.of(products, offer, List.of());
        var filter = new ClassFilter(offer.firstCourseId(), null, null, null, null, null, true, null);
        var eligible = pricing.choices(new Product(selected, offer.tuition(), kind == Kind.COMBO),
                customer(lead, studentId), registrationId, training.classes(user, filter));
        return Options.of(products, offer, eligible);
    }

    // Dựng đối tượng Customer chuẩn hóa email chữ thường để truyền sang bộ tính giá ưu đãi.
    private static Customer customer(Lead lead, UUID studentId) {
        return new Customer(lead.leadId(), studentId, lead.email()==null ? "" :
                lead.email().strip().toLowerCase(java.util.Locale.ROOT));
    }

    // Xác thực kind khớp với courseId (SINGLE) hoặc comboId (COMBO) và trả về ID sản phẩm tương ứng.
    private static UUID productId(Kind kind, UUID courseId, UUID comboId) {
        if (kind == Kind.SINGLE && comboId != null || kind == Kind.COMBO && courseId != null) {
            throw new ApiException(BAD_REQUEST, "Mã khóa học hoặc combo không khớp hình thức đăng ký.");
        }
        return kind == Kind.COMBO ? comboId : courseId;
    }

    // [#102 | Công] Danh sách ghi danh đang hiệu lực của Sale theo tháng/năm và phân trang.
    public RegistrationList list(AuthUserSession user, Integer month, Integer year, PageQuery page) {
        SalesAccess.require(user, "sales.registrations.view");
        return registrations.list(user.userId(), month, year, page);
    }

    // [#103 | Công] Xem chi tiết 1 hồ sơ ghi danh đang hiệu lực (ENROLLED).
    public Registration detail(AuthUserSession user, UUID id) {
        SalesAccess.require(user, "sales.registrations.view");
        return active(user, id, false);
    }

    // Tìm hồ sơ ghi danh của Sale và chặn nếu đã bị hủy (trả 409 khi lock=true, 404 khi đọc thường).
    private Registration active(AuthUserSession user, UUID id, boolean lock) {
        var item = registrations.find(user.userId(), id, lock)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy hồ sơ đăng ký."));
        if (!"ENROLLED".equals(item.registrationStatus())) {
            throw new ApiException(lock ? CONFLICT : NOT_FOUND, "Hồ sơ đăng ký đã bị hủy.");
        }
        return item;
    }

    // [#104 | Công] Xem trước thông tin lớp, cam kết đầu ra và học phí sau ưu đãi mà không khóa dòng hay ghi DB.
    public Preview preview(AuthUserSession user, RegistrationRequest input) {
        var editing = input.registrationId()!=null;
        SalesAccess.require(user, editing ? "sales.registrations.update" : "sales.registrations.create");
        return prepare(user, input, false, editing ? active(user,input.registrationId(),false) : null).view();
    }

    // Gói dữ liệu đã kiểm tra và tính giá từ prepare() để tái sử dụng cho cả preview và lưu chính thức.
    private record Prepared(Preview view, Lead lead, Customer customer, RegistrationClass classroom) {}

    // Kiểm tra đầy đủ điều kiện ghi danh (lead, email, offerVersion, lớp thuộc khóa đầu, còn tuyển sinh,
    // không trùng lớp/hàng đợi, cam kết đầu ra) và tính học phí sau ưu đãi. Khi lock=true sẽ khóa dòng và đối chiếu giá/phiên bản.
    private Prepared prepare(AuthUserSession user, RegistrationRequest input, boolean lock, Registration previous) {
        UUID product = productId(input.kind(), input.courseId(), input.comboId());
        if (product == null) throw new ApiException(BAD_REQUEST, "Vui lòng chọn khóa học hoặc combo.");
        var lead = leads.mine(user, input.leadId(), lock);
        if (lead.linkedStudentId() == null && (lead.email() == null || lead.email().isBlank())) {
            throw new ApiException(BAD_REQUEST, "Vui lòng bổ sung email của học viên trong hồ sơ khách hàng trước khi ghi danh.");
        }
        var offer = courses.registrationOffer(product, input.kind() == Kind.COMBO, lock);
        if (lock && !Objects.equals(input.offerVersion(), offer.version())) {
            throw new ApiException(CONFLICT, "Học phí hoặc lộ trình đã thay đổi. Vui lòng xem trước lại.");
        }
        var classroom = training.registrationClass(input.classId(), lock);
        if (!offer.firstCourseId().equals(classroom.courseId())) {
            throw new ApiException(BAD_REQUEST, "Lớp không thuộc khóa học đã chọn hoặc khóa đầu của combo.");
        }
        boolean newSeat = previous == null || !previous.classId().equals(classroom.classId())
                || !previous.leadId().equals(input.leadId());
        if (newSeat && !classroom.recruiting()) {
            throw new ApiException(CONFLICT, "Lớp đã ngừng tuyển sinh. Chỉ được đăng ký trước ngày khai giảng.");
        }
        var account = students.resolve(lead.linkedStudentId(), lead.email(), lock);
        placements.requireAvailable(account.studentId(), lead.leadId(), lead.email(),
                previous == null ? null : previous.id(), lock);
        Integer score = lead.entryTestScore();
        Integer minimum = offer.minEntryScore();
        var commitment = score == null ? Commitment.UNDETERMINED
                : minimum == null || score >= minimum ? Commitment.VALID : Commitment.LOST;
        var warnings = score == null
                ? List.of("Học viên chưa có điểm test đầu vào. Vui lòng cập nhật điểm test trước khi đăng ký.")
                : List.<String>of();
        var customer = customer(lead, account.studentId());
        boolean unchanged = previous!=null && previous.leadId().equals(lead.leadId())
                && previous.classId().equals(classroom.classId()) && Objects.equals(previous.comboId(),offer.comboId())
                && previous.courseId().equals(classroom.courseId());
        var quote = pricing.preview(new Product(product, offer.tuition(), input.kind()==Kind.COMBO), customer,
                classroom.branchId(), classroom.classId(), input.participants(), input.voucherCode(), input.selectedPromotionId(),
                previous==null ? null : previous.registrationId(), unchanged, previous==null ? 0 : previous.tuitionVnd(), lock);
        if (lock && (!Objects.equals(input.expectedPromotionId(),quote.promotionId())
                || !Objects.equals(input.expectedPromotionVersion(),quote.promotionVersion())
                || (quote.promotionId()!=null && input.expectedFinalPrice()==null)
                || (input.expectedFinalPrice()!=null && input.expectedFinalPrice()!=quote.finalPrice()))) {
            throw new ApiException(CONFLICT, "Ưu đãi hoặc học phí đã thay đổi. Vui lòng xem lại trước khi chốt.");
        }
        var view = new Preview(lead.leadId(), account.clientStudentId(), account.username(), lead.fullName(),
                lead.email(), input.kind(), classroom.courseId(), offer.comboId(), offer.name(),
                classroom.classId(), classroom.classCode(), classroom.schedule(), classroom.teacher(),
                classroom.occupancy(), classroom.branch(), score, minimum, commitment, offer.version(),
                quote.finalPrice(), warnings, quote, unchanged);
        return new Prepared(view, lead, customer, classroom);
    }

    // [#105 | Công] Tạo ghi danh mới trong transaction; hỗ trợ Idempotency-Key để trả lại kết quả cũ nếu gửi lặp cùng nội dung.
    @Transactional
    public Registration create(AuthUserSession user, RegistrationRequest input, String key) {
        SalesAccess.require(user, "sales.registrations.create");
        if (key != null) {
            if (key.isBlank()) throw new ApiException(BAD_REQUEST, "Idempotency-Key không được để trống.");
            String hash = TokenSecrets.hash(json.writeValueAsString(input));
            var replay = keys.reserve(user.userId(), key, hash, OffsetDateTime.now(clock));
            if (replay.isPresent()) {
                if (!hash.equals(replay.get().hash())) {
                    throw new ApiException(CONFLICT, "Idempotency-Key đã dùng cho nội dung đăng ký khác.");
                }
                return replay.get().response();
            }
        }
        var created = save(user, null, input);
        if (key != null) keys.complete(user.userId(), key, created);
        return created;
    }

    // [#106 | Công] Cập nhật ghi danh: kiểm tra version, chặn sửa nếu đã đối soát học phí, chặn đổi lớp sau ngày khai giảng hoặc đã có điểm.
    @Transactional
    public Registration update(AuthUserSession user, UUID id, RegistrationRequest input) {
        SalesAccess.require(user, "sales.registrations.update");
        var previous = active(user, id, true);
        SalesAccess.checkVersion(input.version(), previous.version());
        if (previous.paymentApproved()) {
            throw new ApiException(CONFLICT, "Ghi danh đã đối soát. Vui lòng liên hệ Kế toán để xử lý hoàn tiền.");
        }
        if (!previous.classId().equals(input.classId()) && !previous.canChangeClass()) {
            throw new ApiException(CONFLICT, "Chỉ có thể đổi lớp khi học viên đã được xếp lớp và chưa đến ngày khai giảng.");
        }
        if (!previous.classId().equals(input.classId()) || !previous.leadId().equals(input.leadId())) {
            requireNoGrades(id);
        }
        return save(user, previous, input);
    }

    // Lưu ghi danh (thêm mới hoặc cập nhật) sau khi khóa và kiểm tra điểm test, tài khoản học viên, sĩ số lớp.
    // Đồng thời ghi nhận lịch sử áp dụng ưu đãi (nếu giá chưa khóa) và liên kết tài khoản học viên vào lead.
    private Registration save(AuthUserSession user, Registration previous, RegistrationRequest input) {
        var prepared = prepare(user, input, true, previous);
        var view = prepared.view();
        if (view.entryTestScore() == null) {
            throw new ApiException(BAD_REQUEST,
                    "Học viên chưa có điểm test đầu vào. Vui lòng cập nhật điểm test trước khi đăng ký.");
        }
        if (!Objects.equals(input.clientStudentId(), view.clientStudentId())) {
            throw new ApiException(CONFLICT, "Tài khoản học viên vừa thay đổi. Vui lòng kiểm tra lại đăng ký.");
        }
        var classroom = prepared.classroom();
        boolean newSeat = previous == null || !previous.classId().equals(classroom.classId());
        if (newSeat && classroom.occupancy() >= classroom.capacity()) {
            throw new ApiException(CONFLICT, "Lớp đã hết chỗ.");
        }
        UUID id = previous == null ? UUID.randomUUID() : previous.id();
        try {
            if (!registrations.save(user.userId(), id, view, classroom.branchId(), prepared.customer().studentId(),
                    LocalDate.now(clock), input.paymentMethod(), previous == null)) {
                throw new ApiException(CONFLICT, "Không thể đổi lớp. Vui lòng tải lại hồ sơ đăng ký.");
            }
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Học viên đã có trong lớp này.");
        }
        if (!view.priceLocked()) pricing.record(id, prepared.customer(), input.participants(), view.pricing());
        leads.linkStudent(prepared.lead(), prepared.customer().studentId());
        return active(user, id, false);
    }

    // [#107 | Công] Hủy ghi danh: kiểm tra version, chặn hủy nếu đã đối soát học phí hoặc học viên đã có điểm.
    @Transactional
    public Registration cancel(AuthUserSession user, UUID id, CancelRequest input) {
        SalesAccess.require(user, "sales.registrations.update");
        var previous = active(user, id, true);
        SalesAccess.checkVersion(input.version(), previous.version());
        if (previous.paymentApproved()) {
            throw new ApiException(CONFLICT, "Ghi danh đã đối soát. Vui lòng liên hệ Kế toán để xử lý hoàn tiền.");
        }
        requireNoGrades(id);
        registrations.cancel(user.userId(), id);
        return registrations.find(user.userId(), id, false).orElseThrow();
    }

    // Chặn đổi lớp hoặc hủy ghi danh khi học viên đã có điểm thi/điểm bài tập.
    private void requireNoGrades(UUID id) {
        if (registrations.hasGrades(id)) {
            throw new ApiException(CONFLICT, "Học viên đã có điểm trong lớp.");
        }
    }
}
