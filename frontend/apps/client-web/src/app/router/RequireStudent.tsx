import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { ErrorBlock, LoadingBlock } from '@/components/ui/StateViews'
import { useStudentCourseAccess } from '@/features/student-portal/hooks/useStudentPortal'

export function RequireStudent({ course = false, children }: { course?: boolean; children?: ReactNode }) {
  const location = useLocation()
  const { user, checking, hasEnrollment, error, retry } = useStudentCourseAccess(course)
  if (!user) {
    const from = location.pathname + location.search + location.hash
    return <Navigate to="/login" state={{ from }} replace />
  }
  if (course) {
    if (checking) return <LoadingBlock label="Đang kiểm tra thông tin ghi danh..." />
    if (error) return <ErrorBlock message="Chưa kiểm tra được thông tin ghi danh." onRetry={() => void retry()} />
    if (!hasEnrollment) return <Navigate to="/test-online" state={{ enrollmentRequired: true }} replace />
  }
  return children ?? <Outlet key={user.id} />
}
