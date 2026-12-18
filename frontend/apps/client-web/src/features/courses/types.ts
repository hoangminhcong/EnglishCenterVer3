import type { CourseDetails } from '@english-center/contracts'
export type {
  CourseBenefitsSection, CourseIntroductionSection, CourseOutcomesSection, CourseVideoMedia,
} from '@english-center/contracts'

export type CourseStatus = 'active' | 'paused' | 'draft' | 'archived'

export interface Course extends CourseDetails {
  id: string
  slug: string // Đường dẫn động: /courses/:slug
  code: string
  name: string // Tên khóa học hiển thị trên Card & Hero (VD: "FOUNDATION TOEIC (Xây nền)")
  scheduleTitle: string // Tên hiển thị trên bảng Lịch khai giảng
  scheduleSubtitle: string // Mô tả ngắn ở bảng Lịch khai giảng
  targetScore: string // Mức điểm mục tiêu (VD: "Xây dựng nền tảng", "350+ TOEIC", "450+ TOEIC", "700+ TOEIC")
  target: string // Giữ tương thích với các component cũ
  shortDescription?: string // Mô tả ngắn hiển thị trên Card & Hero (nếu Admin đã nhập)
  description: string // Mô tả tổng quan (có thể rỗng nếu Admin chưa nhập)
  highlights: string[] // Điểm nổi bật ngắn gọn trên Card (có thể rỗng)
  thumbnail: string // Ảnh đại diện trên Card
  image: string // Bí danh tương thích ngược với thumbnail
  tuitionFee: number // 0 = Liên hệ tư vấn
  duration?: string // VD: "2 tháng (24 buổi)"
  sessionsCount?: number
  level?: string

  status: CourseStatus // 'active' (Đang mở đăng ký), 'paused' (Tạm ngừng), 'draft' | 'archived' (Ẩn trên trang công khai)
  isFeatured: boolean
  displayOrder: number
  createdAt: string
  updatedAt: string
}
