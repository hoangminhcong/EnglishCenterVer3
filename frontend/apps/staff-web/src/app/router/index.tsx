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
  NoAccessPage,
  StaffNotFoundPage,
  StaffRouteErrorPage,
  StudentPortalRedirectPage,
} from '@/components/StaffSystemPages'
import { StaffLayout } from '@/layouts/StaffLayout/StaffLayout'
import { StaffLoginPage } from '@/features/auth/pages/StaffLoginPage'
import { staffAliases, staffPages, type StaffPagePath } from '@/services/permissions/staffRoutes'

const pageElements: Record<StaffPagePath, ReactNode> = {
  '/dashboard': <StaffDashboardPage />,
  '/accounting/overview': <AccountingPage page="overview" key="overview" />,
  '/accounting/payments': <AccountingPage page="payments" key="payments" />,
  '/accounting/payroll': <AccountingPage page="payroll" key="payroll" />,
  '/accounting/expenses': <AccountingPage page="expenses" key="expenses" />,
  '/academic/students': <AcademicStudentsPage />,
  '/academic/classes': <AcademicClassesPage />,
  '/academic/course-content': <AcademicCourseContentPage />,
  '/teacher/dashboard': <TeacherDashboardPage />,
  '/teacher/teaching-plans': <TeacherPlansPage />,
  '/teacher/attendance': <TeacherAttendancePage />,
  '/teacher/assignments': <TeacherAssignmentsPage />,
  '/teacher/gradebook': <TeacherGradebookPage />,
  '/teacher/progress': <TeacherProgressPage />,
  '/teacher/schedule': <TeacherSchedulePage />,
  '/sales/dashboard': <SalesDashboardPage />,
  '/sales/courses': <SalesCoursesPage />,
  '/sales/registrations/new': <SalesNewRegistrationPage />,
  '/sales/registrations': <SalesRegistrationsListPage />,
  '/accounts': <AccountsPage />,
  '/accounts/roles': <RolesPage />,
  '/courses': <CoursesPage />,
  '/training': <TrainingSupervisionPage />,
  '/content/center-info': <CenterInfoPage />,
  '/content/branches': <BranchesPage />,
  '/content/news': <NewsPage />,
  '/content/achievements': <AchievementsPage />,
  '/learning/tests': <TestsListPage />,
  '/learning/tests/:testId': <TestAuthoringPage />,
  '/config/toeic': <ToeicConfigPage />,
  '/reports': <ReportsPage />,
}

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
    element: <AuthGuard><PermissionGuard /></AuthGuard>,
    errorElement: <StaffRouteErrorPage />,
    children: [{
      element: <StaffLayout />,
      children: [
        { path: '/', handle: 'system', element: <StaffHomeRedirect /> },
        { path: '/staff', handle: 'system', element: <Navigate to="/" replace /> },
        { path: '/profile', element: renderLazy(<StaffProfilePage />) },
        ...staffPages.map(({ path }) => ({ path, element: renderLazy(pageElements[path]) })),
        ...staffAliases.map(({ path, to }) => ({ path, element: <Navigate to={to} replace /> })),
        { path: '/no-access', handle: 'no-access', element: <NoAccessPage /> },
        { path: '/403', element: null },
        { path: '/404', handle: 'system', element: <StaffNotFoundPage /> },
        { path: '*', handle: 'system', element: <StaffNotFoundPage /> },
      ],
    }],
  },
])
