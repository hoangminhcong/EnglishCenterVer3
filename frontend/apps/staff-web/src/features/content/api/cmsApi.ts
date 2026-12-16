import { buildSeedNews, buildSeedAchievements } from '@english-center/contracts'
import {
  isIsoDateExpiredInVietnam,
  isValidEmail,
  isValidSlug,
  slugifyVi,
  toSafeHttpUrl,
} from '@english-center/utils'
import type { CenterInfoSettings } from '@/config/center.config'
import { INITIAL_CENTER_INFO_SETTINGS } from '../../../config/centerSettings.ts'
import { StaffApiClientError } from '@/services/api/httpClient'
import { mockDelay, readMockCollection, writeMockCollection } from '../../../services/mock/mockStorage.ts'
import { createUniqueId } from '@/shared/utils/staffFormatters'
import type {
  AchievementInput,
  BranchOption,
  ManagedAchievementRecord,
  ManagedBranchRecord,
  ManagedJobRecord,
  ManagedNewsRecord,
} from '@/features/content/types/cms.types'

export const CENTER_INFO_MOCK_KEY = 'ec_staff_mock_center_info_v6'
export const BRANCHES_MOCK_KEY = 'ec_staff_mock_branches_v6'
export const NEWS_MOCK_KEY = 'ec_staff_mock_news_v6'
export const JOBS_MOCK_KEY = 'ec_staff_mock_jobs_v6'
export const ACHIEVEMENTS_MOCK_KEY = 'ec_staff_mock_achievements_v6'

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

export function formatAnonymizedStudentName(fullName: string, anonymize: boolean): string {
  if (!anonymize) return fullName
  const parts = fullName.trim().split(/\s+/)
  if (parts.length <= 1) return fullName
  const first = parts[0] ?? ''
  const last = parts[parts.length - 1] ?? ''
  const middleInitials = parts
    .slice(1, -1)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(' ')
  return [first, middleInitials, `${last.charAt(0).toUpperCase()}.`].filter(Boolean).join(' ')
}

function readNews(): ManagedNewsRecord[] {
  const records = readMockCollection(NEWS_MOCK_KEY, buildSeedNews)
  // Earlier demo versions stored drafts, hidden items and scheduled publications.
  if (records.every(record => record.status === 'published' || record.status === 'archived')) return records
  const migrated = records.map(record => record.status === 'published' ? record : { ...record, status: 'archived' as const })
  writeMockCollection(NEWS_MOCK_KEY, migrated)
  return migrated
}

export const cmsApi = {
  async getCenterInfo(): Promise<CenterInfoSettings> {
    await mockDelay(100)
    return readMockCollection(CENTER_INFO_MOCK_KEY, () => INITIAL_CENTER_INFO_SETTINGS)
  },

  async updateCenterInfo(
    next: Omit<CenterInfoSettings, 'updatedAt' | 'updatedBy'>,
    actorLabel: string,
  ): Promise<CenterInfoSettings> {
    await mockDelay()
    const saved: CenterInfoSettings = {
      ...next,
      updatedAt: new Date().toISOString(),
      updatedBy: actorLabel,
    }
    writeMockCollection(CENTER_INFO_MOCK_KEY, saved)
    return saved
  },

  async listActiveBranches(): Promise<BranchOption[]> {
    return (await cmsApi.listBranches()).filter((branch) => branch.isActive)
  },

  async listBranches(): Promise<ManagedBranchRecord[]> {
    await mockDelay(100)
    const list = readMockCollection(BRANCHES_MOCK_KEY, buildSeedBranches)
    return [...list].sort(
      (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name, 'vi'),
    )
  },

  async upsertBranch(
    input: Omit<ManagedBranchRecord, 'displayOrder'> & { displayOrder?: number },
    isEdit: boolean,
  ): Promise<ManagedBranchRecord> {
    const trimmedEmail = input.email.trim()
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      throw new StaffApiClientError('Email cơ sở không đúng định dạng hợp lệ.', 400)
    }

    await mockDelay()
    const current = readMockCollection(BRANCHES_MOCK_KEY, buildSeedBranches)
    const normalizedId = input.id.trim().toLowerCase()

    if (isEdit) {
      const idx = current.findIndex((b) => b.id === normalizedId)
      if (idx === -1) {
        throw new StaffApiClientError('Không tìm thấy cơ sở cần cập nhật.', 404)
      }
      const updated: ManagedBranchRecord = {
        ...current[idx]!,
        ...input,
        id: normalizedId,
        email: trimmedEmail,
        workingHours: input.workingHours.trim() || '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
        displayOrder: Math.max(1, Number(input.displayOrder) || current[idx]!.displayOrder),
      }
      const next = [...current]
      next[idx] = updated
      writeMockCollection(BRANCHES_MOCK_KEY, next)
      return updated
    }

    if (current.some((b) => b.id === normalizedId)) {
      throw new StaffApiClientError('Mã định danh cơ sở đã tồn tại.', 409)
    }

    const created: ManagedBranchRecord = {
      ...input,
      id: normalizedId,
      email: trimmedEmail,
      workingHours: input.workingHours.trim() || '08:00 – 21:45 (Thứ Hai - Thứ Bảy)',
      displayOrder: Math.max(1, Number(input.displayOrder) || current.length + 1),
    }
    const next = [...current, created]
    writeMockCollection(BRANCHES_MOCK_KEY, next)
    return created
  },

  async listNews(): Promise<ManagedNewsRecord[]> {
    await mockDelay(100)
    return readNews()
  },

  async upsertNews(
    input: Omit<ManagedNewsRecord, 'id' | 'updatedAt'> & { id?: string },
  ): Promise<ManagedNewsRecord> {
    const normalizedSlug = slugifyVi(input.slug || input.title)
    if (!input.title.trim() || !normalizedSlug || !isValidSlug(normalizedSlug)) {
      throw new StaffApiClientError('Tiêu đề và Đường dẫn Slug bài viết không hợp lệ.', 400)
    }
    if (input.blocks.length === 0) {
      throw new StaffApiClientError('Bài viết tin tức phải có ít nhất 1 khối nội dung.', 400)
    }
    for (const blk of input.blocks) {
      if ((blk.type === 'heading' || blk.type === 'paragraph') && !blk.text.trim()) {
        throw new StaffApiClientError('Không được để trống nội dung văn bản trong khối bài viết.', 400)
      }
      if (blk.type === 'list' && blk.items.map((i) => i.trim()).filter(Boolean).length === 0) {
        throw new StaffApiClientError('Khối danh sách phải có ít nhất 1 ý nội dung.', 400)
      }
      if (blk.type === 'link' && (!blk.label.trim() || !toSafeHttpUrl(blk.href.trim()))) {
        throw new StaffApiClientError('Khối liên kết phải có nhãn và URL http/https hợp lệ.', 400)
      }
      if (
        blk.type === 'image' &&
        (!blk.src.trim() || (!toSafeHttpUrl(blk.src.trim()) && !blk.src.startsWith('data:image/')))
      ) {
        throw new StaffApiClientError('Khối hình ảnh phải có URL ảnh hợp lệ.', 400)
      }
    }

    const sanitized = {
      ...input,
      title: input.title.trim(),
      slug: normalizedSlug,
    }

    await mockDelay()
    const current = readNews()
    const dup = current.find(
      (n) => n.slug.toLowerCase() === normalizedSlug && n.id !== input.id,
    )
    if (dup) {
      throw new StaffApiClientError('Slug bài viết tin tức đã tồn tại.', 409)
    }

    const nowIso = new Date().toISOString()
    if (input.id) {
      const idx = current.findIndex((n) => n.id === input.id)
      if (idx === -1) throw new StaffApiClientError('Không tìm thấy bài viết.', 404)
      const updated: ManagedNewsRecord = {
        ...current[idx]!,
        ...sanitized,
        id: input.id,
        updatedAt: nowIso,
      }
      const next = [...current]
      next[idx] = updated
      writeMockCollection(NEWS_MOCK_KEY, next)
      return updated
    }

    const created: ManagedNewsRecord = {
      ...sanitized,
      id: createUniqueId('news'),
      updatedAt: nowIso,
    }
    const next = [created, ...current]
    writeMockCollection(NEWS_MOCK_KEY, next)
    return created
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

  async listAchievements(): Promise<ManagedAchievementRecord[]> {
    await mockDelay(100)
    return readMockCollection(ACHIEVEMENTS_MOCK_KEY, buildSeedAchievements)
  },

  async upsertAchievement(
    input: AchievementInput,
  ): Promise<ManagedAchievementRecord> {
    const normalizedSlug = slugifyVi(input.slug || input.studentFullName)
    if (!input.studentFullName.trim() || !normalizedSlug || !isValidSlug(normalizedSlug)) {
      throw new StaffApiClientError('Vui lòng nhập Họ tên học viên và Đường dẫn Slug hợp lệ.', 400)
    }

    const hasListening = input.listeningScore !== undefined
    const hasReading = input.readingScore !== undefined
    if (hasListening || hasReading) {
      if (
        !Number.isInteger(input.listeningScore) ||
        (input.listeningScore as number) < 5 ||
        (input.listeningScore as number) > 495 ||
        (input.listeningScore as number) % 5 !== 0 ||
        !Number.isInteger(input.readingScore) ||
        (input.readingScore as number) < 5 ||
        (input.readingScore as number) > 495 ||
        (input.readingScore as number) % 5 !== 0
      ) {
        throw new StaffApiClientError(
          'Điểm Listening và Reading phải từ 5 đến 495, theo bước 5 điểm.',
          400,
        )
      }
    }
    const resolvedTotalScore =
      hasListening && hasReading
        ? (input.listeningScore as number) + (input.readingScore as number)
        : input.totalScore

    if (!Number.isInteger(resolvedTotalScore) || resolvedTotalScore < 10 || resolvedTotalScore > 990 || resolvedTotalScore % 5 !== 0) {
      throw new StaffApiClientError('Tổng điểm TOEIC từ 10 đến 990, theo bước 5 điểm.', 400)
    }
    const sanitized = { ...input, totalScore: resolvedTotalScore, studentFullName: input.studentFullName.trim(), slug: normalizedSlug }

    await mockDelay()
    const current = readMockCollection(ACHIEVEMENTS_MOCK_KEY, buildSeedAchievements)
    const dup = current.find(
      (a) => a.slug.toLowerCase() === normalizedSlug && a.id !== input.id,
    )
    if (dup) {
      throw new StaffApiClientError('Slug bài vinh danh học viên đã tồn tại.', 409)
    }

    const nowIso = new Date().toISOString()

    if (input.id) {
      const idx = current.findIndex((a) => a.id === input.id)
      if (idx === -1) throw new StaffApiClientError('Không tìm thấy hồ sơ thành tích.', 404)
      if (input.updatedAt && input.updatedAt !== current[idx]!.updatedAt) {
        throw new StaffApiClientError('Hồ sơ đã thay đổi. Hãy mở lại hồ sơ để kiểm tra trạng thái đồng ý hiện tại.', 409)
      }
      const updated: ManagedAchievementRecord = {
        ...current[idx]!,
        ...sanitized,
        id: input.id,
        updatedAt: nowIso,
      }
      const next = [...current]
      next[idx] = updated
      writeMockCollection(ACHIEVEMENTS_MOCK_KEY, next)
      return updated
    }

    const created: ManagedAchievementRecord = {
      ...sanitized,
      id: createUniqueId('ach'),
      updatedAt: nowIso,
    }
    const next = [created, ...current]
    writeMockCollection(ACHIEVEMENTS_MOCK_KEY, next)
    return created
  },

  async revokeAchievementConsent(
    id: string,
    reasonNote: string,
  ): Promise<ManagedAchievementRecord> {

    await mockDelay()
    const current = readMockCollection(ACHIEVEMENTS_MOCK_KEY, buildSeedAchievements)
    const idx = current.findIndex((a) => a.id === id)
    if (idx === -1) throw new StaffApiClientError('Không tìm thấy hồ sơ thành tích.', 404)

    const prev = current[idx]!
    const updated: ManagedAchievementRecord = {
      ...prev,
      publicConsentGranted: false,
      status: prev.status === 'published' ? 'hidden' : prev.status,
      consentNote: reasonNote.trim() || 'Đã thu hồi đồng ý công khai theo yêu cầu học viên.',
      updatedAt: new Date().toISOString(),
    }
    const next = [...current]
    next[idx] = updated
    writeMockCollection(ACHIEVEMENTS_MOCK_KEY, next)
    return updated
  },
}
