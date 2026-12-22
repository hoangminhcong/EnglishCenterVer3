import { lazyWithRetry } from '@/app/router/lazyWithRetry'

export const AccountingPage = lazyWithRetry(() =>
  import('@/features/accounting/AccountingPage'),
)
export const StaffProfilePage = lazyWithRetry(() =>
  import('@/features/auth/pages/StaffProfilePage').then((m) => ({ default: m.StaffProfilePage })),
)
export const StaffDashboardPage = lazyWithRetry(() =>
  import('@/features/dashboard/pages/StaffDashboardPage').then((m) => ({
    default: m.StaffDashboardPage,
  })),
)
export const AccountsPage = lazyWithRetry(() =>
  import('@/features/accounts/pages/AccountsPage').then((m) => ({ default: m.AccountsPage })),
)
export const RolesPage = lazyWithRetry(() =>
  import('@/features/accounts/pages/RolesPage').then((m) => ({ default: m.RolesPage })),
)
export const CoursesPage = lazyWithRetry(() =>
  import('@/features/courses/pages/CoursesPage').then((m) => ({ default: m.CoursesPage })),
)
export const TrainingSupervisionPage = lazyWithRetry(() =>
  import('@/features/training/pages/TrainingSupervisionPage').then((m) => ({
    default: m.TrainingSupervisionPage,
  })),
)
export const CenterInfoPage = lazyWithRetry(() =>
  import('@/features/content/pages/CenterInfoPage').then((m) => ({ default: m.CenterInfoPage })),
)
export const BranchesPage = lazyWithRetry(() =>
  import('@/features/content/pages/BranchesPage').then((m) => ({ default: m.BranchesPage })),
)
export const NewsPage = lazyWithRetry(() =>
  import('@/features/content/pages/NewsPage').then((m) => ({ default: m.NewsPage })),
)
export const AchievementsPage = lazyWithRetry(() =>
  import('@/features/content/pages/AchievementsPage').then((m) => ({
    default: m.AchievementsPage,
  })),
)
export const TestsListPage = lazyWithRetry(() =>
  import('@/features/learning/pages/TestsListPage').then((m) => ({ default: m.TestsListPage })),
)
export const TestAuthoringPage = lazyWithRetry(() =>
  import('@/features/learning/pages/TestAuthoringPage').then((m) => ({
    default: m.TestAuthoringPage,
  })),
)
export const ToeicConfigPage = lazyWithRetry(() =>
  import('@/features/toeic-config/pages/ToeicConfigPage').then((m) => ({
    default: m.ToeicConfigPage,
  })),
)
export const ReportsPage = lazyWithRetry(() =>
  import('@/features/reports/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
)
export const SalesDashboardPage = lazyWithRetry(() =>
  import('@/features/sales/pages/SalesDashboardPage').then((m) => ({
    default: m.SalesDashboardPage,
  })),
)
export const SalesCoursesPage = lazyWithRetry(() =>
  import('@/features/sales/pages/SalesCoursesPage').then((m) => ({
    default: m.SalesCoursesPage,
  })),
)
export const SalesNewRegistrationPage = lazyWithRetry(() =>
  import('@/features/sales/pages/SalesNewRegistrationPage').then((m) => ({
    default: m.SalesNewRegistrationPage,
  })),
)
export const SalesRegistrationsListPage = lazyWithRetry(() =>
  import('@/features/sales/pages/SalesRegistrationsListPage').then((m) => ({
    default: m.SalesRegistrationsListPage,
  })),
)
export const AcademicStudentsPage = lazyWithRetry(() =>
  import('@/features/academic/pages/AcademicStudentsPage').then((m) => ({
    default: m.AcademicStudentsPage,
  })),
)
export const AcademicClassesPage = lazyWithRetry(() =>
  import('@/features/academic/pages/AcademicClassesPage').then((m) => ({
    default: m.AcademicClassesPage,
  })),
)
export const AcademicCourseContentPage = lazyWithRetry(() =>
  import('@/features/academic/pages/AcademicCourseContentPage').then((m) => ({
    default: m.AcademicCourseContentPage,
  })),
)
export const TeacherDashboardPage = lazyWithRetry(() =>
  import('@/features/teacher/pages/TeacherDashboardPage').then((m) => ({
    default: m.TeacherDashboardPage,
  })),
)
export const TeacherPlansPage = lazyWithRetry(() =>
  import('@/features/teacher/pages/TeacherPlansPage').then((m) => ({
    default: m.TeacherPlansPage,
  })),
)
export const TeacherAttendancePage = lazyWithRetry(() =>
  import('@/features/teacher/pages/TeacherAttendancePage').then((m) => ({
    default: m.TeacherAttendancePage,
  })),
)
export const TeacherAssignmentsPage = lazyWithRetry(() =>
  import('@/features/teacher/pages/TeacherAssignmentsPage').then((m) => ({
    default: m.TeacherAssignmentsPage,
  })),
)
export const TeacherGradebookPage = lazyWithRetry(() =>
  import('@/features/teacher/pages/TeacherGradebookPage').then((m) => ({
    default: m.TeacherGradebookPage,
  })),
)
export const TeacherProgressPage = lazyWithRetry(() =>
  import('@/features/teacher/pages/TeacherProgressPage').then((m) => ({
    default: m.TeacherProgressPage,
  })),
)
export const TeacherSchedulePage = lazyWithRetry(() =>
  import('@/features/teacher/pages/TeacherSchedulePage').then((m) => ({
    default: m.TeacherSchedulePage,
  })),
)
