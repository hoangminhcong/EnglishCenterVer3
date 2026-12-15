import { createBrowserRouter, Navigate } from 'react-router-dom'
import { LegacyStudentHistoryDetailRedirect } from '@/app/router/LegacyStudentHistoryDetailRedirect'
import { RequireStudent } from '@/app/router/RequireStudent'
import PublicLayout from '@/layouts/PublicLayout'
import StudentLayout from '@/layouts/StudentLayout'
import VocabularyPage from '@/features/vocabulary/VocabularyPage'
import RouteErrorPage from '@/pages/RouteErrorPage'

import HomePage from '@/pages/HomePage'
import ContactPage from '@/pages/ContactPage'
import NotFoundPage from '@/pages/NotFoundPage'
import StaffPortalRedirectPage from '@/pages/StaffPortalRedirectPage'

import { CoursesPage, CourseDetailPage } from '@/features/courses'
import { SchedulePage } from '@/features/schedules'

import StudentsPage from '@/features/student-news/pages/StudentsPage'

import BranchesPage from '@/features/about/pages/BranchesPage'
import NewsPage from '@/features/about/pages/NewsPage'
import NewsDetailPage from '@/features/about/pages/NewsDetailPage'

import {
  TestListPage,
  TestDetailPage,
  TestTakingPage,
  TestResultPage,
  TestHistoryPage,
  TestHistoryDetailPage,
} from '@/features/test-online'

import { AuthPage } from '@/features/auth/pages/AuthPage'
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage'
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage'
import {
  StudentAssignmentsPage,
  StudentDashboardPage,
  StudentExamResultsPage,
  StudentLearningPlanPage,
  StudentProfilePage,
  StudentSchedulePage,
  StudentTuitionPage,
} from '@/features/student-portal'

export const router = createBrowserRouter([
  {
    path: '/demo/student',
    element: <RequireStudent course><StudentLayout demo /></RequireStudent>,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'my-courses', element: <Navigate to="/demo/student/dashboard" replace /> },
      { path: 'dashboard', element: <StudentDashboardPage /> },
      { path: 'assignments', element: <StudentAssignmentsPage /> },
      { path: 'exam-results', element: <StudentExamResultsPage /> },
    ],
  },
  // Các trang làm bài & thiết lập đề thi độc lập toàn màn hình (không chứa Header và Footer của website)
  {
    element: <RequireStudent />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/test-online/:slug', element: <TestDetailPage /> },
      { path: '/test-online/attempt/:attemptId', element: <TestTakingPage /> },
    ],
  },
  // Khu vực CỔNG HỌC VIÊN (English Center Student Portal – Khóa học của tôi)
  {
    element: <RequireStudent course><StudentLayout /></RequireStudent>,
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/student', element: <Navigate to="/student/dashboard" replace /> },
      { path: '/student/my-courses', element: <Navigate to="/student/dashboard" replace /> },
      {
        path: '/student/my-courses/:enrollmentId',
        element: <Navigate to="/student/dashboard" replace />,
      },
      { path: '/student/dashboard', element: <StudentDashboardPage /> },
      { path: '/student/learning-plan', element: <StudentLearningPlanPage /> },
      { path: '/student/assignments', element: <StudentAssignmentsPage /> },
      { path: '/student/exam-results', element: <StudentExamResultsPage /> },
      { path: '/student/vocabulary/*', element: <VocabularyPage /> },
      { path: '/student/schedule', element: <StudentSchedulePage /> },
      { path: '/student/tuition', element: <StudentTuitionPage /> },
      { path: '/student/profile', element: <StudentProfilePage /> },
    ],
  },
  {
    element: <PublicLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/schedule', element: <SchedulePage /> },
      { path: '/courses', element: <CoursesPage /> },
      { path: '/courses/:slug', element: <CourseDetailPage /> },

      // Khu vực Học viên & Thành tích công khai
      { path: '/hoc-vien', element: <StudentsPage /> },
      { path: '/hoc-vien/:slug', element: <Navigate to="/hoc-vien" replace /> },

      // Khu vực TEST ONLINE (Danh sách đề, Kết quả & Lịch sử làm bài chính thức)
      {
        element: <RequireStudent />,
        children: [
          { path: '/test-online', element: <TestListPage /> },
          { path: '/test-online/result/:attemptId', element: <TestResultPage /> },
          { path: '/test-history', element: <TestHistoryPage /> },
          { path: '/test-history/:attemptId', element: <TestHistoryDetailPage /> },
        ],
      },

      // Chuyển hướng đường dẫn lịch sử phụ về đường dẫn chính thức duy nhất (/test-history)
      { path: '/student/history', element: <Navigate to="/test-history" replace /> },
      { path: '/student/history/:attemptId', element: <LegacyStudentHistoryDetailRedirect /> },

      // Khu vực Hệ thống Tài khoản Học viên
      { path: '/login', element: <AuthPage defaultTab="login" /> },
      { path: '/register', element: <AuthPage defaultTab="register" /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/change-password', element: <ChangePasswordPage /> },

      { path: '/contact', element: <ContactPage /> },
      { path: '/about/branches', element: <BranchesPage /> },
      { path: '/about/news', element: <NewsPage /> },
      { path: '/about/news/:id', element: <NewsDetailPage /> },

      // Chuyển hướng rõ ràng nếu người dùng gõ nhầm đường dẫn nhân sự trên Client Web
      { path: '/staff', element: <StaffPortalRedirectPage /> },
      { path: '/staff/*', element: <StaffPortalRedirectPage /> },
      { path: '/admin', element: <StaffPortalRedirectPage /> },
      { path: '/admin/*', element: <StaffPortalRedirectPage /> },
      { path: '/sales', element: <StaffPortalRedirectPage /> },
      { path: '/sales/*', element: <StaffPortalRedirectPage /> },
      { path: '/accounting', element: <StaffPortalRedirectPage /> },
      { path: '/accounting/*', element: <StaffPortalRedirectPage /> },
      { path: '/academic', element: <StaffPortalRedirectPage /> },
      { path: '/academic/*', element: <StaffPortalRedirectPage /> },
      { path: '/teacher', element: <StaffPortalRedirectPage /> },
      { path: '/teacher/*', element: <StaffPortalRedirectPage /> },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
