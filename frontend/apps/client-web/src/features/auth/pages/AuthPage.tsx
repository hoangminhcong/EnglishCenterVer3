import { useEffect, useRef, useState } from 'react'
import JustValidate from 'just-validate'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { usePageTitle } from '@/hooks/usePageTitle'
import { loginReturnPath } from '@english-center/utils'
import { useQuery } from '@tanstack/react-query'
import { clientReturnTarget, studentHome } from '@/app/router/clientAccess'
import { attemptApi } from '@/features/test-online/api/attemptApi'
import AuthFormField from '../components/AuthFormField'
import { authService, authSessionStore, authValidators } from '../services/authService'
import { useStudentCourseAccess } from '@/features/student-portal/hooks/useStudentPortal'
import { FormLogin } from '../components/FormLogin'
import { validationConfig } from '../services/validationConfig'

interface AuthPageProps {
  defaultTab?: 'login' | 'register'
}

interface AuthLocationState {
  from?: string
  registeredMessage?: string
  registeredUsername?: string
}

export function AuthPage({ defaultTab = 'login' }: AuthPageProps) {
  const navigate = useNavigate()
  const location = useLocation()

  // Route /login và /register dùng chung AuthPage. defaultTab chọn form hiển thị.
  const isRegisterMode = defaultTab === 'register'
  usePageTitle(isRegisterMode ? 'Đăng ký' : 'Đăng nhập')

  // Router mang theo trang người dùng muốn quay lại và thông tin sau khi đăng ký.
  const locState = (location.state as AuthLocationState | null) ?? null
  const target = clientReturnTarget(loginReturnPath(location.state, location.search))
  const rawFrom = target?.path

  // Trạng thái form đăng ký. Các ô nhập cập nhật giá trị qua onChange.
  const [regFullName, setRegFullName] = useState('')
  const [regUsername, setRegUsername] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regConfirmPassword, setRegConfirmPassword] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [registerError, setRegisterError] = useState('')
  const [verificationEmail, setVerificationEmail] = useState('')
  const registerFormRef = useRef<HTMLFormElement>(null)
  const [isRegistering, setIsRegistering] = useState(false)

  const { user, checking, hasEnrollment } = useStudentCourseAccess(!target || target.course || !!target.attemptId)
  const attemptId = target?.attemptId
  const ownership = useQuery({
    queryKey: ['return-attempt', user?.id, attemptId],
    enabled: Boolean(user && attemptId),
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      if (!user || !attemptId) return false
      const attempt = await attemptApi.getAttemptById(attemptId)
      return attempt?.studentId === user.id
    },
  })

  // ĐĂNG KÝ. Chỉ gắn JustValidate khi trang đang hiển thị form đăng ký.
  useEffect(() => {
    const form = registerFormRef.current
    if (!isRegisterMode || !form) return

    let active = true
    let submitting = false
    setIsRegistering(false)
    const validator = new JustValidate(form, validationConfig)

    validator
      .addField('#reg-fullname', [{
        validator: (value) => Boolean(String(value).trim()),
        errorMessage: 'Vui lòng nhập họ và tên.',
      }])
      // authValidators trả chuỗi rỗng khi hợp lệ, hoặc trả thông báo để hiện dưới ô.
      .addField('#reg-username', [{
        validator: (value) => !authValidators.username(String(value)),
        errorMessage: (value) => authValidators.username(String(value)),
      }])
      .addField('#reg-email', [{
        validator: (value) => !authValidators.email(String(value)),
        errorMessage: (value) => authValidators.email(String(value)),
      }])
      .addField('#reg-phone', [{
        validator: (value) => !authValidators.phone(String(value)),
        errorMessage: (value) => authValidators.phone(String(value)),
      }])
      .addField('#reg-password', [{
        validator: (value) => !authValidators.passwordStrength(String(value)),
        errorMessage: (value) => authValidators.passwordStrength(String(value)),
      }])
      // So với giá trị hiện tại của ô mật khẩu, kể cả khi người dùng vừa sửa ô đó.
      .addField('#reg-confirm-password', [
        {
          validator: (value) => Boolean(String(value).trim()),
          errorMessage: 'Vui lòng nhập lại mật khẩu.',
        },
        {
          validator: (value, fields) => value === fields['#reg-password']?.elem.value,
          errorMessage: 'Mật khẩu xác nhận không khớp.',
        },
      ])
      // Chỉ gửi dữ liệu khi tất cả các ô đã hợp lệ.
      .onSuccess(async () => {
        if (submitting || !active) return
        submitting = true
        setIsRegistering(true)
        setRegisterError('')
        // Lấy giá trị của cả 6 ô từ form vừa gửi. AuthFormField đặt name của mỗi ô bằng id.
        const data = new FormData(form)
        const username = String(data.get('reg-username') ?? '')

        try {
          // Ghép các giá trị thành dữ liệu đăng ký. Ví dụ, ô reg-fullname trở thành trường fullName.
          // authService.register gửi dữ liệu sang backend. await chờ kết quả trước khi chuyển trang.
          const response = await authService.register({
            fullName: String(data.get('reg-fullname') ?? ''),
            username,
            email: String(data.get('reg-email') ?? ''),
            phone: String(data.get('reg-phone') ?? ''),
            password: String(data.get('reg-password') ?? ''),
            confirmPassword: String(data.get('reg-confirm-password') ?? ''),
          })
          if (!active) return
          if (!response.success) {
            setRegisterError(response.message)
            return
          }
          if (response.verificationRequired) {
            setRegPassword('')
            setRegConfirmPassword('')
            setVerificationEmail(String(data.get('reg-email') ?? '').trim())
            return
          }
          if (authSessionStore.getCurrentUser()) return
          setRegPassword('')
          setRegConfirmPassword('')
          navigate('/login', {
            replace: true,
            state: {
              from: rawFrom,
              registeredMessage: response.message,
              registeredUsername: username.trim(),
            } satisfies AuthLocationState,
          })
        } catch (error) {
          if (active) {
            setRegisterError(error instanceof Error ? error.message : 'Không thể đăng ký lúc này. Vui lòng thử lại.')
          }
        } finally {
          submitting = false
          if (active) setIsRegistering(false)
        }
      })

    // Gỡ listener và bỏ qua kết quả đến muộn nếu người dùng đã rời form.
    return () => {
      active = false
      validator.destroy()
    }
  }, [isRegisterMode, navigate, rawFrom])

  if (user) {
    if (checking || (attemptId && ownership.isPending)) return <p role="status">Đang mở trang học viên...</p>
    const allowed = target && (!target.course || hasEnrollment) && (!attemptId || ownership.data === true)
    return <Navigate to={allowed ? target.path : studentHome(hasEnrollment)} replace />
  }

  // Hiển thị form theo route. Lỗi từng ô do JustValidate hiển thị, lỗi gửi form do React hiển thị.
  return (
    <div className="ec-reading-font bg-[#F5FAFE] py-10 md:py-14">
      <div className="px-4 sm:px-6">
        {!isRegisterMode ? (
          <FormLogin from={rawFrom} registeredMessage={locState?.registeredMessage} registeredUsername={locState?.registeredUsername} />
        ) : (
          <section
            aria-label="Đăng ký tài khoản"
            className="mx-auto max-w-[520px] rounded-[18px] border border-[#DCEAF3] bg-white p-6 shadow-[0_8px_24px_rgba(36,59,83,0.06)] sm:p-7"
          >
            <div className="mb-5">
              <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#243B53]">
                Đăng ký tài khoản
              </h1>
              <p className="mt-1 text-[13.5px] text-[#64748B]">
                Tạo tài khoản để làm Test Online và lưu kết quả. Mục “Khóa học của tôi” sẽ mở khi bạn ghi danh tại trung tâm.
              </p>
            </div>

            {verificationEmail && isRegisterMode ? (
              <div role="status" className="mb-4 flex items-start gap-2.5 rounded-[12px] border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-[13.5px] leading-relaxed text-[#065F46]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                <p className="min-w-0">Kiểm tra hộp thư <strong className="break-all">{verificationEmail}</strong> và mục Thư rác.</p>
              </div>
            ) : null}

            {registerError ? (
              <div className="mb-4 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[13px] font-medium text-[#DC2626]">
                {registerError}
              </div>
            ) : null}

            <form
              id="registerForm"
              ref={registerFormRef}
              onChange={() => {
                setRegisterError('')
                setVerificationEmail('')
              }}
              noValidate
            >
              <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
                <AuthFormField
                  id="reg-fullname"
                  label="Họ và tên"
                  autoComplete="name"
                  placeholder="Nguyễn Văn A"
                  value={regFullName}
                  onChange={setRegFullName}
                />

                <AuthFormField
                  id="reg-username"
                  label="Tên đăng nhập"
                  autoComplete="username"
                  placeholder="nguyenvana"
                  value={regUsername}
                  onChange={setRegUsername}
                />

                <AuthFormField
                  id="reg-email"
                  type="email"
                  label="Email"
                  autoComplete="email"
                  placeholder="email@example.com"
                  value={regEmail}
                  onChange={setRegEmail}
                />

                <AuthFormField
                  id="reg-phone"
                  type="tel"
                  label="Số điện thoại"
                  autoComplete="tel"
                  placeholder="09xxxxxxxx"
                  value={regPhone}
                  onChange={setRegPhone}
                />

                <AuthFormField
                  id="reg-password"
                  type="password"
                  label="Mật khẩu"
                  autoComplete="new-password"
                  placeholder="Tối thiểu 8 ký tự (chữ + số)"
                  value={regPassword}
                  onChange={setRegPassword}
                />

                <AuthFormField
                  id="reg-confirm-password"
                  type="password"
                  label="Nhập lại mật khẩu"
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                  value={regConfirmPassword}
                  onChange={setRegConfirmPassword}
                />
              </div>

              <div className="mt-5">
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#2878B8] px-4 text-[14px] font-semibold text-white transition-all hover:bg-[#1F6399] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {isRegistering ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang tạo tài khoản...</span>
                    </>
                  ) : (
                    <span>Đăng ký tài khoản</span>
                  )}
                </button>
              </div>
            </form>

            <div className="mt-5 border-t border-[#DCEAF3] pt-4 text-center text-[13.5px] text-[#64748B]">
              Đã có tài khoản?{' '}
              <Link
                to="/login"
                state={rawFrom ? { from: rawFrom } : undefined}
                className="font-semibold text-[#2878B8] hover:underline"
              >
                Đăng nhập
              </Link>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
