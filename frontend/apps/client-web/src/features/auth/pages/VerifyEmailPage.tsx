import { studentHome } from '@/app/router/clientAccess'
import { useStudentCourseAccess } from '@/features/student-portal/hooks/useStudentPortal'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { usePageTitle } from '@/hooks/usePageTitle'
import { authService } from '../services/authService'

const pendingVerifications = new Map<string, Promise<{ success: boolean; message: string }>>()

function getVerificationPromise(token: string) {
  let request = pendingVerifications.get(token)
  if (!request) {
    request = authService.verifyRegistration(token)
    pendingVerifications.set(token, request)
  }
  return request
}

export function VerifyEmailPage() {
  usePageTitle('Xác nhận email học viên')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') ?? ''

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(token ? 'verifying' : 'error')
  const { user, checking, hasEnrollment } = useStudentCourseAccess(status === 'success')
  const destination = user ? studentHome(hasEnrollment) : '/login'
  const [message, setMessage] = useState(
    token ? 'Đang xác nhận email và kích hoạt khóa học của bạn...' : 'Liên kết xác nhận email không hợp lệ.',
  )

  useEffect(() => {
    if (!token) return
    let active = true

    void getVerificationPromise(token).then((result) => {
      if (!active) return
      if (result.success) {
        setStatus('success')
        setMessage(result.message)
      } else {
        setStatus('error')
        setMessage(result.message)
      }
    })

    return () => {
      active = false
    }
  }, [token])

  useEffect(() => {
    if (status !== 'success' || checking) return
    const timer = window.setTimeout(() => navigate(destination, { replace: true }), 900)
    return () => window.clearTimeout(timer)
  }, [checking, status, destination, navigate])

  return (
    <div className="ec-reading-font bg-[#F5FAFE] py-12 md:py-16">
      <div className="mx-auto max-w-[460px] px-4">
        <div className="rounded-[18px] border border-[#DCEAF3] bg-white p-6 text-center shadow-[0_8px_24px_rgba(36,59,83,0.06)] sm:p-8">
          {status === 'verifying' && (
            <div className="space-y-3">
              <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#2878B8]" />
              <h1 className="text-[20px] font-bold text-[#243B53]">Đang xác nhận email</h1>
              <p className="text-[13.5px] text-[#64748B]">{message}</p>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-4">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#059669]" />
              <h1 className="text-[20px] font-bold text-[#243B53]">Kích hoạt tài khoản thành công</h1>
              <p className="text-[13.5px] text-[#065F46]">{message}</p>
              {!checking && <Link
                to={destination}
                className="inline-flex h-[42px] items-center justify-center rounded-[10px] bg-[#2878B8] px-5 text-[14px] font-semibold text-white hover:bg-[#1F6399]"
              >
                Về trang học viên
              </Link>}
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-4">
              <AlertCircle className="mx-auto h-10 w-10 text-[#DC2626]" />
              <h1 className="text-[20px] font-bold text-[#243B53]">Không thể xác nhận email</h1>
              <p className="text-[13.5px] text-[#64748B]">{message}</p>
              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <Link
                  to="/register"
                  className="inline-flex h-[40px] items-center justify-center rounded-[10px] bg-[#2878B8] px-4 text-[13.5px] font-semibold text-white hover:bg-[#1F6399]"
                >
                  Đăng ký lại
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-[40px] items-center justify-center rounded-[10px] border border-[#DCEAF3] px-4 text-[13.5px] font-semibold text-[#243B53] hover:bg-[#F5FAFE]"
                >
                  Về trang đăng nhập
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
