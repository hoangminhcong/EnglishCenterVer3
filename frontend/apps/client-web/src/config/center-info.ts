export const CONSULTATION_SECTION_ID = 'consultation-form'
export const STUDENTS_PATH = '/hoc-vien'
export const LISTENING_READING_PATH = '/tai-lieu/listening-reading'
export const EXAM_REVIEW_PATH = '/tai-lieu/review-de-thi'
export const DOCUMENTS_PATH = LISTENING_READING_PATH
export const SCHEDULE_PATH = '/schedule'
export const TEST_ONLINE_PATH = '/test-online'
export const TEST_HISTORY_PATH = '/test-history'

export const consultationHighlights = [
  'Học đúng lộ trình, đạt mục tiêu',
  'Cam kết chất lượng đào tạo',
  'Đồng hành và hỗ trợ học viên',
]

export const consultationOptions = {
  levels: ['Mất gốc', 'Chưa rõ nền', '350–400 LR', '450–600 LR', '600–700 LR'],
  goals: ['450–600 LR', '700–900 LR', '250–300 SW'],
  times: ['Buổi sáng', 'Buổi chiều', 'Buổi tối', 'Bất kỳ thời gian nào'],
}

export interface NavChild {
  label: string
  to: string
}

export interface NavItem {
  label: string
  to?: string
  dropdown?: boolean
  children?: NavChild[]
}

export const navItems: NavItem[] = [
  {
    label: 'Về chúng tôi',
    dropdown: true,
    children: [
      { label: 'Hệ thống cơ sở', to: '/about/branches' },
      { label: 'Tin tức', to: '/about/news' },
    ],
  },
  { label: 'Lịch khai giảng', to: SCHEDULE_PATH },
  { label: 'Khóa học', to: '/courses' },
  { label: 'Học viên', to: STUDENTS_PATH },
  { label: 'Liên hệ', to: '/contact' },
]
