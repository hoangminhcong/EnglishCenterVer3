// Only disconnected workflows use these fixtures. They refer to legacy branch codes.
import { isIsoDateExpiredInVietnam, isValidSlug, slugifyVi } from '@english-center/utils'
import { StaffApiClientError } from '@/services/api/httpClient'
import { mockDelay, readMockCollection, writeMockCollection } from '../../../services/mock/mockStorage.ts'
import { createUniqueId } from '@/shared/utils/staffFormatters'
import type { BranchOption, ManagedBranchRecord, ManagedJobRecord } from '../types/cms.types'

const BRANCHES_MOCK_KEY = 'ec_staff_mock_branches_v6'
const JOBS_MOCK_KEY = 'ec_staff_mock_jobs_v6'

function buildSeedBranches(): ManagedBranchRecord[] {
  return [
    {
      id: 'toeic-online',
      name: 'TOEIC Online (Trực tuyến tương tác)',
      shortLabel: 'TOEIC Online',
      studyMode: 'Online',
      city: 'Trực tuyến',
      district: 'Toàn quốc',
      address: 'Học trực tuyến qua nền tảng Zoom & Hệ thống LMS English Center',
      phone: '0989 688 990',
      email: 'online@englishcenter.edu.vn',
      workingHours: '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
      lat: 21.0285,
      lng: 105.8542,
      mapUrl: '',
      isActive: true,
      showOnMap: false,
      showInSchedule: true,
      displayOrder: 1,
    },
    {
      id: 'cs-ha-dong',
      name: 'Cơ sở 1 – Hà Đông',
      shortLabel: 'Cs. Hà Đông',
      studyMode: 'Offline',
      city: 'Hà Nội',
      district: 'Hà Đông',
      address: 'Số 18, Đường Trần Phú, Quận Hà Đông, Hà Nội',
      phone: '0989 688 901',
      email: 'hadong@englishcenter.edu.vn',
      workingHours: '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
      lat: 20.971,
      lng: 105.777,
      mapUrl: 'https://www.google.com/maps/search/?api=1&query=20.971,105.777',
      isActive: true,
      showOnMap: true,
      showInSchedule: true,
      displayOrder: 2,
    },
    {
      id: 'cs-nam-tu-liem',
      name: 'Cơ sở 2 – Nam Từ Liêm',
      shortLabel: 'Cs. Nam Từ Liêm',
      studyMode: 'Offline',
      city: 'Hà Nội',
      district: 'Nam Từ Liêm',
      address: 'Số 56, Phố Nhổn, Quận Nam Từ Liêm, Hà Nội',
      phone: '0989 688 902',
      email: 'namtuliem@englishcenter.edu.vn',
      workingHours: '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
      lat: 21.0537,
      lng: 105.7351,
      mapUrl: 'https://www.google.com/maps/search/?api=1&query=21.0537,105.7351',
      isActive: true,
      showOnMap: true,
      showInSchedule: true,
      displayOrder: 3,
    },
    {
      id: 'cs-hai-ba-trung',
      name: 'Cơ sở 3 – Hai Bà Trưng',
      shortLabel: 'Cs. Hai Bà Trưng',
      studyMode: 'Offline',
      city: 'Hà Nội',
      district: 'Hai Bà Trưng',
      address: 'Số 102, Phố Tạ Quang Bửu, Quận Hai Bà Trưng, Hà Nội',
      phone: '0989 688 903',
      email: 'haibatrung@englishcenter.edu.vn',
      workingHours: '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
      lat: 21.005,
      lng: 105.857,
      mapUrl: 'https://www.google.com/maps/search/?api=1&query=21.005,105.857',
      isActive: true,
      showOnMap: true,
      showInSchedule: true,
      displayOrder: 4,
    },
    {
      id: 'cs-tay-son',
      name: 'Cơ sở 4 – Tây Sơn',
      shortLabel: 'Cs. Tây Sơn',
      studyMode: 'Offline',
      city: 'Hà Nội',
      district: 'Đống Đa',
      address: 'Số 229, Phố Tây Sơn, Quận Đống Đa, Hà Nội',
      phone: '0989 688 904',
      email: 'tayson@englishcenter.edu.vn',
      workingHours: '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
      lat: 21.0068,
      lng: 105.8239,
      mapUrl: 'https://www.google.com/maps/search/?api=1&query=21.0068,105.8239',
      isActive: true,
      showOnMap: true,
      showInSchedule: true,
      displayOrder: 5,
    },
    {
      id: 'cs-kim-ma',
      name: 'Cơ sở 5 – Kim Mã',
      shortLabel: 'Cs. Kim Mã',
      studyMode: 'Offline',
      city: 'Hà Nội',
      district: 'Ba Đình',
      address: 'Số 88, Phố Kim Mã, Quận Ba Đình, Hà Nội',
      phone: '0989 688 905',
      email: 'kimma@englishcenter.edu.vn',
      workingHours: '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
      lat: 21.0327,
      lng: 105.8266,
      mapUrl: 'https://www.google.com/maps/search/?api=1&query=21.0327,105.8266',
      isActive: true,
      showOnMap: true,
      showInSchedule: true,
      displayOrder: 6,
    },
  ]
}

function buildSeedJobs(): ManagedJobRecord[] {
  return [
    {
      id: 'giao-vien-toeic',
      slug: 'giao-vien-toeic',
      title: 'Giảng viên TOEIC Listening & Reading (850–950+)',
      position: 'Giảng dạy',
      type: 'Toàn thời gian',
      quantity: 3,
      branchId: 'cs-ha-dong',
      branchLabel: 'Các cơ sở Hà Nội & Online',
      salary: '18.000.000 – 28.000.000đ',
      deadline: '2027-02-28',
      applicationEmail: 'hr@englishcenter.edu.vn',
      excerpt:
        'Giảng dạy các lớp TOEIC mục tiêu 450+ và 700+, chấm chữa bài và đồng hành sát sao cùng học viên.',
      description: [
        'Trực tiếp đứng lớp các khóa Foundation, Camp Bomb 450+ hoặc Submarine 700+ theo giáo trình chuẩn của trung tâm.',
        'Theo dõi chuyên cần, chấm nhận xét bài tập định kỳ và phối hợp Giáo vụ hỗ trợ học viên yếu.',
      ],
      requirements: [
        'Sở hữu chứng chỉ TOEIC 900+ còn hiệu lực hoặc tương đương IELTS 7.5+.',
        'Kỹ năng sư phạm rõ ràng, truyền cảm hứng và tận tâm với sự tiến bộ của học viên.',
      ],
      benefits: [
        'Thu nhập cạnh tranh theo năng lực + thưởng vượt cam kết đầu ra của lớp.',
        'Được đào tạo chuyên môn định kỳ và lộ trình thăng tiến Trưởng nhóm Học thuật.',
      ],
      status: 'published',
      updatedAt: '2026-11-18T08:00:00.000Z',
    },
    {
      id: 'tu-van-tuyen-sinh',
      slug: 'chuyen-vien-tu-van-tuyen-sinh',
      title: 'Chuyên viên Tư vấn Tuyển sinh Khóa học',
      position: 'Tuyển sinh',
      type: 'Toàn thời gian',
      quantity: 2,
      branchId: 'cs-nam-tu-liem',
      branchLabel: 'Cơ sở 1 – Hà Đông & Cơ sở 2 – Nam Từ Liêm',
      salary: '10.000.000 – 18.000.000đ (Lương cứng + Thưởng KPI)',
      deadline: '2027-01-31',
      applicationEmail: 'hr@englishcenter.edu.vn',
      excerpt:
        'Tiếp nhận nhu cầu học tập, sắp xếp lịch kiểm tra đầu vào và tư vấn lộ trình học phù hợp cho học viên.',
      description: [
        'Liên hệ tư vấn học viên đăng ký qua Website, Fanpage và trực tiếp tại quầy tư vấn cơ sở.',
        'Lập hồ sơ đăng ký khóa học và phối hợp Giáo vụ – Kế toán hoàn tất thủ tục nhập học.',
      ],
      requirements: [
        'Giao tiếp tự tin, trung thực, lắng nghe và thấu hiểu nhu cầu người học.',
        'Sử dụng thành thạo công cụ quản lý CRM văn phòng.',
      ],
      benefits: [
        'Nguồn khách hàng tiềm năng chủ động từ hệ thống Marketing trung tâm.',
        'Đóng BHXH đầy đủ, tài trợ 100% học phí các khóa tiếng Anh nội bộ.',
      ],
      status: 'published',
      updatedAt: '2026-11-19T09:30:00.000Z',
    },
    {
      id: 'tro-giang-hoc-thuat',
      slug: 'tro-giang-hoc-thuat-toeic',
      title: 'Trợ giảng Học thuật TOEIC (Part-time Sinh viên)',
      position: 'Trợ giảng',
      type: 'Bán thời gian',
      quantity: 5,
      branchId: 'cs-hai-ba-trung',
      branchLabel: 'Cơ sở 3 – Hai Bà Trưng & Cơ sở 4 – Tây Sơn',
      salary: '45.000 – 75.000đ/giờ',
      deadline: '2027-02-15',
      applicationEmail: 'hr@englishcenter.edu.vn',
      excerpt:
        'Hỗ trợ giảng viên điểm danh, chữa bài tập nhóm nhỏ và kèm phụ đạo học viên trước giờ học.',
      description: [
        'Chấm bài tập về nhà trên hệ thống và giải đáp thắc mắc ngữ pháp – từ vựng cho học viên.',
        'Hỗ trợ tổ chức các buổi thi Giữa khóa và Cuối khóa tại cơ sở.',
      ],
      requirements: [
        'Sinh viên năm 2–4 đạt điểm TOEIC từ 750+ trở lên.',
        'Nhiệt tình, trách nhiệm, đảm bảo tối thiểu 3 ca tối mỗi tuần.',
      ],
      benefits: [
        'Cơ hội đào tạo trở thành Giảng viên chính thức ngay sau khi tốt nghiệp.',
        'Môi trường sư phạm trẻ trung, chuyên nghiệp.',
      ],
      status: 'published',
      updatedAt: '2026-11-21T10:00:00.000Z',
    },
  ]
}

export const demoCmsApi = {
  async listActiveBranches(): Promise<BranchOption[]> {
    return (await demoCmsApi.listBranches()).filter((branch) => branch.isActive)
  },

  async listBranches(): Promise<ManagedBranchRecord[]> {
    await mockDelay(100)
    const list = readMockCollection(BRANCHES_MOCK_KEY, buildSeedBranches)
    return [...list].sort(
      (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name, 'vi'),
    )
  },

  async listJobs(): Promise<ManagedJobRecord[]> {
    await mockDelay(100)
    return readMockCollection(JOBS_MOCK_KEY, buildSeedJobs)
  },

  async upsertJob(
    input: Omit<ManagedJobRecord, 'id' | 'updatedAt'> & { id?: string },
  ): Promise<ManagedJobRecord> {
    const normalizedSlug = slugifyVi(input.slug || input.title)
    if (!input.title.trim() || !normalizedSlug || !isValidSlug(normalizedSlug)) {
      throw new StaffApiClientError('Chức danh tuyển dụng và Đường dẫn Slug không hợp lệ.', 400)
    }
    if (input.description.length === 0 || input.requirements.length === 0) {
      throw new StaffApiClientError(
        'Tin tuyển dụng bắt buộc có Mô tả công việc và Yêu cầu ứng viên.',
        400,
      )
    }
    if (
      input.status === 'published' &&
      (!input.deadline || isIsoDateExpiredInVietnam(input.deadline))
    ) {
      throw new StaffApiClientError(
        'Không thể đăng công khai tin tuyển dụng có hạn nộp hồ sơ đã qua.',
        400,
      )
    }

    const sanitized = {
      ...input,
      title: input.title.trim(),
      slug: normalizedSlug,
    }

    await mockDelay()
    const current = readMockCollection(JOBS_MOCK_KEY, buildSeedJobs)
    const dup = current.find(
      (j) => j.slug.toLowerCase() === normalizedSlug && j.id !== input.id,
    )
    if (dup) {
      throw new StaffApiClientError('Slug tin tuyển dụng đã tồn tại.', 409)
    }

    const nowIso = new Date().toISOString()
    if (input.id) {
      const idx = current.findIndex((j) => j.id === input.id)
      if (idx === -1) throw new StaffApiClientError('Không tìm thấy tin tuyển dụng.', 404)
      const updated: ManagedJobRecord = {
        ...current[idx]!,
        ...sanitized,
        id: input.id,
        updatedAt: nowIso,
      }
      const next = [...current]
      next[idx] = updated
      writeMockCollection(JOBS_MOCK_KEY, next)
      return updated
    }

    const created: ManagedJobRecord = {
      ...sanitized,
      id: createUniqueId('job'),
      updatedAt: nowIso,
    }
    const next = [created, ...current]
    writeMockCollection(JOBS_MOCK_KEY, next)
    return created
  },
}
