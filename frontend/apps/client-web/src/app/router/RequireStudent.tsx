import { Fragment, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { clientReturnTarget, studentHome } from './clientAccess'
import { ErrorBlock, LoadingBlock } from '@/components/ui/StateViews'
import { useStudentCourseAccess } from '@/features/student-portal/hooks/useStudentPortal'

export function RequireStudent({ course = false, children }: { course?: boolean; children?: ReactNode }) {
  const location = useLocation()
  const { user } = useAuth()
  const [previous, setPrevious] = useState(user?.id)
  const switched = previous && user && previous !== user.id
  const personal = !!clientReturnTarget(location.pathname)?.attemptId || (course && !!location.search)
  const { checking, hasEnrollment, error, retry } = useStudentCourseAccess(course || !!(switched && personal))
  if (!user) {
    const from = location.pathname + location.search + location.hash
    return <Navigate to="/login" state={{ from }} replace />
  }
  if (switched && personal) {
    if (checking) return <LoadingBlock label="Đang mở trang học viên..." />
    return <Navigate to={studentHome(hasEnrollment)} replace />
  }
  if (previous !== user.id) setPrevious(user.id)
  if (course) {
    if (checking) return <LoadingBlock label="Đang kiểm tra thông tin ghi danh..." />
    if (error) return <ErrorBlock message="Chưa kiểm tra được thông tin ghi danh." onRetry={() => void retry()} />
    if (!hasEnrollment) return <Navigate to="/test-online" state={{ enrollmentRequired: true }} replace />
  }
  return <Fragment key={user.id}>{children ?? <Outlet />}</Fragment>
}
