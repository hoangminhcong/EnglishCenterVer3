import type { AuthenticatedStaffSessionDto, PermissionCode } from '@english-center/contracts'
import { hasAllPermissions, TEACHER_PROGRESS_PERMISSIONS } from './permissions.config'
export const staffPages = [
  {
    role: 'ACCOUNTANT',
    path: '/accounting/overview',
    title: 'Tổng quan doanh thu',
    icon: 'fin_overview',
    permission: 'finance.dashboard.view',
  },
  {
    role: 'ACCOUNTANT',
    path: '/accounting/payments',
    title: 'Lịch sử đóng tiền',
    icon: 'fin_payments',
    permission: 'finance.payments.view',
  },
  {
    role: 'ACCOUNTANT',
    path: '/accounting/payroll',
    title: 'Trả lương nhân sự',
    icon: 'fin_payroll',
    permission: 'finance.payroll.view',
  },
  {
    role: 'ACCOUNTANT',
    path: '/accounting/expenses',
    title: 'Chi phí & Sổ quỹ',
    icon: 'fin_expenses',
    permission: 'finance.expenses.view',
  },
  {
    role: 'ADMIN',
    path: '/dashboard',
    icon: 'dashboard',
    title: 'Admin Dashboard',
    permission: 'dashboard.view',
  },
  {
    role: 'ADMIN',
    path: '/accounts',
    icon: 'accounts',
    title: 'Quản lý tài khoản',
    permission: 'accounts.view',
  },
  {
    role: 'ADMIN',
    path: '/accounts/roles',
    icon: 'roles',
    title: 'Vai trò và quyền',
    permission: 'roles.view',
  },
  {
    role: 'ADMIN',
    path: '/courses',
    icon: 'courses',
    title: 'Quản lý khóa học',
    permission: 'courses.view',
  },
  {
    role: 'ADMIN',
    path: '/training',
    icon: 'training',
    title: 'Tổng quan đào tạo',
    permission: 'training.view',
  },
  {
    role: 'ADMIN',
    path: '/content/center-info',
    icon: 'center_info',
    title: 'Thông tin trung tâm',
    permission: 'center_info.view',
  },
  {
    role: 'ADMIN',
    path: '/content/branches',
    icon: 'branches',
    title: 'Hệ thống cơ sở',
    permission: 'branches.view',
  },
  {
    role: 'ADMIN',
    path: '/content/news',
    icon: 'news',
    title: 'Tin tức & Thông báo',
    permission: 'news.view',
  },
  {
    role: 'ADMIN',
    path: '/content/achievements',
    icon: 'achievements',
    title: 'Vinh danh học viên',
    permission: 'achievements.view',
  },
  {
    role: 'ADMIN',
    path: '/learning/tests',
    icon: 'tests',
    title: 'Đề thi online',
    permission: 'tests.view',
  },
  {
    role: 'ADMIN',
    path: '/learning/tests/:testId',
    title: 'Soạn đề thi',
    permission: 'tests.view',
  },
  {
    role: 'ADMIN',
    path: '/config/toeic',
    icon: 'toeic_config',
    title: 'Cấu hình TOEIC',
    permission: 'toeic_config.view',
  },
  {
    role: 'ADMIN',
    path: '/reports',
    icon: 'reports',
    title: 'Báo cáo thống kê',
    permission: 'reports.view',
  },
  {
    role: 'SALES',
    path: '/sales/dashboard',
    icon: 'sales_dashboard',
    title: 'Khách hàng',
    permission: 'sales.dashboard.view',
  },
  {
    role: 'SALES',
    path: '/sales/courses',
    icon: 'sales_courses',
    title: 'Lớp đang mở',
    permission: 'sales.courses.view',
  },
  {
    role: 'SALES',
    path: '/sales/registrations/new',
    icon: 'sales_new_reg',
    title: 'Đăng ký khóa học',
    permission: 'sales.registrations.create',
  },
  {
    role: 'SALES',
    path: '/sales/registrations',
    icon: 'sales_registrations',
    title: 'Danh sách đăng ký',
    permission: 'sales.registrations.view',
  },
  {
    role: 'TEACHER',
    path: '/teacher/dashboard',
    icon: 'tea_dashboard',
    title: 'Teacher Dashboard',
    permission: 'teacher.dashboard.view',
  },
  {
    role: 'TEACHER',
    path: '/teacher/teaching-plans',
    icon: 'tea_plans',
    title: 'Kế hoạch giảng dạy',
    permission: 'teaching-plan.view',
  },
  {
    role: 'TEACHER',
    path: '/teacher/attendance',
    icon: 'tea_attendance',
    title: 'Điểm danh',
    permission: 'attendance.view',
  },
  {
    role: 'TEACHER',
    path: '/teacher/assignments',
    icon: 'tea_assignments',
    title: 'Bài tập',
    permission: 'assignments.view',
  },
  {
    role: 'TEACHER',
    path: '/teacher/gradebook',
    icon: 'tea_gradebook',
    title: 'Bảng điểm',
    permission: 'grades.view',
  },
  {
    role: 'TEACHER',
    path: '/teacher/progress',
    icon: 'tea_progress',
    title: 'Theo dõi lớp học',
    permission: TEACHER_PROGRESS_PERMISSIONS[0],
    requiredPermissions: TEACHER_PROGRESS_PERMISSIONS,
  },
  {
    role: 'TEACHER',
    path: '/teacher/schedule',
    icon: 'tea_schedule',
    title: 'Lịch giảng dạy',
    permission: 'teacher.schedule.view',
  },
  {
    role: 'ACADEMIC',
    path: '/academic/students',
    icon: 'aca_students',
    title: 'Quản lý học viên',
    permission: 'students.view',
  },
  {
    role: 'ACADEMIC',
    path: '/academic/classes',
    icon: 'aca_classes',
    title: 'Quản lý lớp học',
    permission: 'classes.view',
  },
  {
    role: 'ACADEMIC',
    path: '/academic/course-content',
    icon: 'aca_course_content',
    title: 'Quản lý nội dung đào tạo',
    permission: 'course-content.view',
  },
] as const
export function allowedPages(session: AuthenticatedStaffSessionDto) {
  return staffPages.filter(
    (p) => p.role === session.role && session.permissions.includes(p.permission as PermissionCode)
      && (!('requiredPermissions' in p) || hasAllPermissions(session, p.requiredPermissions)),
  )
}

export const roleGroup = {
  ADMIN: 'Quản trị hệ thống (Admin)',
  SALES: 'Tuyển sinh (Sales CRM)',
  ACADEMIC: 'Giáo vụ & Học viên',
  TEACHER: 'Giảng viên',
  ACCOUNTANT: 'Kế toán & Tài chính',
} as const
type RouteWithIcon = Extract<(typeof staffPages)[number], { icon: string }>
export type StaffNavIconName = RouteWithIcon['icon'] | 'cms_hub' | 'learning_hub'
export interface MenuDefinition {
  key: string
  group: string
  label: string
  path: string
  end: boolean
  icon: StaffNavIconName
  children?: MenuDefinition[]
}
export function sidebarItems(session: AuthenticatedStaffSessionDto) {
  const menu: MenuDefinition[] = []
  const groups = new Map<string, MenuDefinition>()
  for (const page of allowedPages(session)) {
    if (!('icon' in page) || page.path === '/accounts/roles') continue
    const item: MenuDefinition = {
      key: page.path,
      path: page.path,
      label: page.title,
      group: roleGroup[session.role],
      icon: page.icon,
      end: true,
    }
    const section = page.path.split('/')[1]
    if (section !== 'content') {
      menu.push(item)
      continue
    }
    let parent = groups.get(section)
    if (!parent) {
      parent = {
        ...item,
        key: section,
        label: 'Nội dung Website (CMS)',
        icon: 'cms_hub',
        children: [],
      }
      groups.set(section, parent)
      menu.push(parent)
    }
    parent.children?.push(item)
  }
  return menu
}
