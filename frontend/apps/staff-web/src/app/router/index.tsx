import { Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { LoadingBlock } from '@english-center/ui'
import { AuthGuard } from '@/app/guards/AuthGuard'
import { PermissionGuard } from '@/app/guards/PermissionGuard'
import { StaffHomeRedirect } from '@/app/guards/StaffHomeRedirect'
import {
  AcademicClassesPage,
  AcademicCourseContentPage,
  AcademicStudentsPage,
  AccountingPage,
  AccountsPage,
  AchievementsPage,
  BranchesPage,
  CenterInfoPage,
  CoursesPage,
  NewsPage,
  ReportsPage,
  RolesPage,
  SalesCoursesPage,
  SalesDashboardPage,
  SalesNewRegistrationPage,
  SalesRegistrationsListPage,
  StaffDashboardPage,
  StaffProfilePage,
  TeacherAssignmentsPage,
  TeacherAttendancePage,
  TeacherDashboardPage,
  TeacherGradebookPage,
  TeacherProgressPage,
  TeacherSchedulePage,
  TeacherPlansPage,
  TestAuthoringPage,
  TestsListPage,
  ToeicConfigPage,
  TrainingSupervisionPage,
} from '@/app/router/lazyPages'
import {
  ForbiddenPage,
  NoAccessPage,
  StaffNotFoundPage,
  StaffRouteErrorPage,
  StudentPortalRedirectPage,
} from '@/components/StaffSystemPages'
import { StaffLayout } from '@/layouts/StaffLayout/StaffLayout'
import { StaffLoginPage } from '@/features/auth/pages/StaffLoginPage'
import { TEACHER_PROGRESS_PERMISSIONS } from '@/services/permissions/permissions.config'

const renderLazy = (node: ReactNode) => (
  <Suspense fallback={<LoadingBlock label="Đang tải phân hệ nghiệp vụ..." />}>{node}</Suspense>
)

export const staffRouter = createBrowserRouter([
  {
    path: '/login',
    element: <StaffLoginPage />,
    errorElement: <StaffRouteErrorPage />,
  },
  {
    path: '/student',
    element: <StudentPortalRedirectPage />,
    errorElement: <StaffRouteErrorPage />,
  },
  {
    path: '/student/*',
    element: <StudentPortalRedirectPage />,
    errorElement: <StaffRouteErrorPage />,
  },
  {
    element: (
      <AuthGuard>
        <StaffLayout />
      </AuthGuard>
    ),
    errorElement: <StaffRouteErrorPage />,
    children: [
      { path: '/', element: <StaffHomeRedirect /> },
      { path: '/staff', element: <Navigate to="/" replace /> },

      // ==================== PERSONAL STAFF ACCOUNT & PASSWORD ====================
      { path: '/profile', element: renderLazy(<StaffProfilePage />) },
      { path: '/account', element: <Navigate to="/profile" replace /> },
      { path: '/change-password', element: <Navigate to="/profile?tab=password" replace /> },

      // ==================== SAFE MODULE ROOT REDIRECTS ====================
      { path: '/admin', element: <Navigate to="/dashboard" replace /> },
      { path: '/admin/dashboard', element: <Navigate to="/dashboard" replace /> },
      { path: '/sales', element: <Navigate to="/sales/dashboard" replace /> },
      { path: '/academic', element: <Navigate to="/academic/students" replace /> },
      { path: '/teacher', element: <Navigate to="/teacher/dashboard" replace /> },
      { path: '/content', element: <Navigate to="/content/center-info" replace /> },
      { path: '/learning', element: <Navigate to="/learning/tests" replace /> },

      {
        path: '/dashboard',
        element: (
          <PermissionGuard permission="dashboard.view">
            {renderLazy(<StaffDashboardPage />)}
          </PermissionGuard>
        ),
      },

      { path: '/accounting', element: <Navigate to="/accounting/overview" replace /> },
      {
        path: '/accounting/overview',
        element: (
          <PermissionGuard permission="finance.dashboard.view">
            {renderLazy(<AccountingPage page="overview" key="overview" />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/accounting/payments',
        element: (
          <PermissionGuard permission="finance.payments.view">
            {renderLazy(<AccountingPage page="payments" key="payments" />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/accounting/payroll',
        element: (
          <PermissionGuard permission="finance.payroll.view">
            {renderLazy(<AccountingPage page="payroll" key="payroll" />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/accounting/expenses',
        element: (
          <PermissionGuard permission="finance.expenses.view">
            {renderLazy(<AccountingPage page="expenses" key="expenses" />)}
          </PermissionGuard>
        ),
      },
      // ==================== ACADEMIC PORTAL ROUTES ====================
      { path: '/academic/dashboard', element: <Navigate to="/academic/students" replace /> },
      {
        path: '/academic/students',
        element: (
          <PermissionGuard permission="students.view">
            {renderLazy(<AcademicStudentsPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/academic/students/:studentId', element: <Navigate to="/academic/students" replace /> },
      {
        path: '/academic/classes',
        element: (
          <PermissionGuard permission="classes.view">
            {renderLazy(<AcademicClassesPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/academic/classes/:classId', element: <Navigate to="/academic/classes" replace /> },
      { path: '/academic/placement', element: <Navigate to="/academic/students?tab=queue" replace /> },
      { path: '/academic/requests', element: <Navigate to="/academic/students?tab=queue" replace /> },
      {
        path: '/academic/course-content',
        element: (
          <PermissionGuard permission="course-content.view">
            {renderLazy(<AcademicCourseContentPage />)}
          </PermissionGuard>
        ),
      },

      // ==================== TEACHER PORTAL ROUTES ====================
      {
        path: '/teacher/dashboard',
        element: (
          <PermissionGuard permission="teacher.dashboard.view">
            {renderLazy(<TeacherDashboardPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/teacher/classes', element: <Navigate to="/teacher/schedule" replace /> },
      { path: '/teacher/classes/:classId', element: <Navigate to="/teacher/schedule" replace /> },
      {
        path: '/teacher/teaching-plans',
        element: (
          <PermissionGuard permission="teaching-plan.view">
            {renderLazy(<TeacherPlansPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/teacher/attendance',
        element: (
          <PermissionGuard permission="attendance.view">
            {renderLazy(<TeacherAttendancePage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/teacher/assignments',
        element: (
          <PermissionGuard permission="assignments.view">
            {renderLazy(<TeacherAssignmentsPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/teacher/gradebook',
        element: (
          <PermissionGuard permission="grades.view">
            {renderLazy(<TeacherGradebookPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/teacher/progress',
        element: (
          <PermissionGuard requiredPermissions={TEACHER_PROGRESS_PERMISSIONS}>
            {renderLazy(<TeacherProgressPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/teacher/schedule',
        element: (
          <PermissionGuard permission="teacher.schedule.view">
            {renderLazy(<TeacherSchedulePage />)}
          </PermissionGuard>
        ),
      },

      // ==================== SALES CRM ROUTES ====================
      {
        path: '/sales/dashboard',
        element: (
          <PermissionGuard permission="sales.dashboard.view">
            {renderLazy(<SalesDashboardPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/sales/leads/:leadId', element: <Navigate to="/sales/dashboard" replace /> },
      {
        path: '/sales/courses',
        element: (
          <PermissionGuard permission="sales.courses.view">
            {renderLazy(<SalesCoursesPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/sales/courses/:courseId', element: <Navigate to="/sales/courses" replace /> },
      {
        path: '/sales/registrations/new',
        element: (
          <PermissionGuard permission="sales.registrations.create">
            {renderLazy(<SalesNewRegistrationPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/sales/registrations',
        element: (
          <PermissionGuard permission="sales.registrations.view">
            {renderLazy(<SalesRegistrationsListPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/sales/registrations/:id', element: <Navigate to="/sales/registrations" replace /> },

      // ==================== ADMIN PORTAL ROUTES ====================
      {
        path: '/accounts',
        element: (
          <PermissionGuard permission="accounts.view">
            {renderLazy(<AccountsPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/accounts/roles',
        element: (
          <PermissionGuard permission="roles.view">
            {renderLazy(<RolesPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/roles',
        element: <Navigate to="/accounts/roles" replace />,
      },
      {
        path: '/courses',
        element: (
          <PermissionGuard permission="courses.view">
            {renderLazy(<CoursesPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/tuition', element: <Navigate to="/courses" replace /> },
      {
        path: '/training',
        element: (
          <PermissionGuard permission="training.view">
            {renderLazy(<TrainingSupervisionPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/content/center-info',
        element: (
          <PermissionGuard permission="center_info.view">
            {renderLazy(<CenterInfoPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/content/branches',
        element: (
          <PermissionGuard permission="branches.view">
            {renderLazy(<BranchesPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/content/news',
        element: (
          <PermissionGuard permission="news.view">
            {renderLazy(<NewsPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/content/achievements',
        element: (
          <PermissionGuard permission="achievements.view">
            {renderLazy(<AchievementsPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/learning/tests',
        element: (
          <PermissionGuard permission="tests.view">
            {renderLazy(<TestsListPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/learning/tests/:testId',
        element: (
          <PermissionGuard permission="tests.view">
            {renderLazy(<TestAuthoringPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/config/toeic',
        element: (
          <PermissionGuard permission="toeic_config.view">
            {renderLazy(<ToeicConfigPage />)}
          </PermissionGuard>
        ),
      },
      {
        path: '/reports',
        element: (
          <PermissionGuard permission="reports.view">
            {renderLazy(<ReportsPage />)}
          </PermissionGuard>
        ),
      },
      { path: '/no-access', element: <NoAccessPage /> },
      { path: '/403', element: <ForbiddenPage /> },
      { path: '/404', element: <StaffNotFoundPage /> },
      { path: '*', element: <StaffNotFoundPage /> },
    ],
  },
])
