import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react'
import JustValidate from 'just-validate'
import { resolveClientAppPortalAccess, sanitizeClientInternalPath } from '@/services/portal/portalResolver'
import { authService, authSessionStore } from '../services/authService'
import { validationConfig } from '../services/validationConfig'
import AuthFormField from './AuthFormField'
import type { ClientPortalRedirectNotice, LoginPayload } from '../types/auth.types'

interface FormLoginProps {
  from?: string
  registeredMessage?: string
  registeredUsername?: string
}

export function FormLogin({ from, registeredMessage, registeredUsername }: FormLoginProps) {
  const navigate = useNavigate()
  // Trạng thái form đăng nhập. Nếu vừa đăng ký, điền sẵn tên đăng nhập đã tạo.
  const [loginIdentifier, setLoginIdentifier] = useState(registeredUsername ?? '')
  const [loginPassword, setLoginPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [loginError, setLoginError] = useState('')
  const loginFormRef = useRef<HTMLFormElement>(null)
  const [portalRedirect, setPortalRedirect] = useState<Pick<ClientPortalRedirectNotice, 'message' | 'safeRedirectUrl'> | null>(null)
  const [isLoggingIn, setIsLoggingIn] = useState(false)

  // ĐĂNG NHẬP. Lấy thẻ form qua ref rồi gắn quy tắc vào từng ô theo id.
  useEffect(() => {
    const form = loginFormRef.current
    if (!form) return

    // [ĐĂNG NHẬP FE - Bước 1] Khởi tạo JustValidate và gắn rule kiểm tra rỗng cho 2 ô nhập
    // active cho biết effect còn hiệu lực. submitting chặn gửi trùng khi đang chờ.
    let active = true
    let submitting = false
    const validator = new JustValidate(form, validationConfig)

    validator
      .addField('#login-identifier', [{
        validator: (value) => Boolean(String(value).trim()),
        errorMessage: 'Vui lòng nhập email hoặc tên đăng nhập.',
      }])
      .addField('#login-password', [{
        validator: (value) => Boolean(String(value).trim()),
        errorMessage: 'Vui lòng nhập mật khẩu.',
      }])
      // JustValidate chỉ gọi onSuccess sau khi cả hai ô đã hợp lệ.
      .onSuccess(async () => {
        if (submitting || !active) return
        submitting = true
        setIsLoggingIn(true)
        setLoginError('')
        setPortalRedirect(null)
        // [ĐĂNG NHẬP FE - Bước 2] Thu thập dữ liệu từ form (rememberMe chỉ có trong FormData khi được tích)
        const data = new FormData(form)

        try {
          const dataFinal = {
            identifier: String(data.get('login-identifier') ?? '').trim(),
            password: String(data.get('login-password') ?? ''),
            rememberMe: data.has('rememberMe'),
          } satisfies LoginPayload
          const result = await authService.login(dataFinal)
          if (!active) return
          // [ĐĂNG NHẬP FE - Bước 4] Nếu tài khoản thuộc STAFF nhưng đăng nhập ở cổng Học viên -> hiện thông báo chuyển sang Cổng Nhân sự
          if (result.outcome === 'PORTAL_REDIRECT_REQUIRED') {
            const portal = resolveClientAppPortalAccess({ accountType: 'STAFF', portal: 'STAFF' })
            setPortalRedirect({
              message: result.message ?? 'Vui lòng đăng nhập tại Cổng Nhân sự.',
              safeRedirectUrl: portal.safeRedirectUrl,
            })
            setLoginPassword('')
            return
          }

          const student = authSessionStore.getCurrentUser()
          if (!student) {
            setLoginError('Tài khoản không có quyền truy cập Cổng Học viên.')
            return
          }
          // [ĐĂNG NHẬP FE - Bước 6] Tính đường dẫn đích hợp lệ (mặc định /student/dashboard) rồi điều hướng vào giao diện học viên
          const nextTarget = sanitizeClientInternalPath(from, student.defaultLandingRoute)
          navigate(nextTarget, { replace: true })
        } catch (error) {
          if (active) setLoginError(error instanceof Error ? error.message : 'Không thể đăng nhập lúc này. Vui lòng thử lại.')
        } finally {
          submitting = false
          if (active) setIsLoggingIn(false)
        }
      })

    // Gỡ sự kiện khi chuyển trang, kể cả khi React StrictMode khởi tạo lại effect.
    return () => {
      active = false
      validator.destroy()
    }
  }, [navigate, from])

  return (
    <section
      aria-label="Đăng nhập"
      className="mx-auto max-w-[440px] rounded-[18px] border border-[#DCEAF3] bg-white p-6 shadow-[0_8px_24px_rgba(36,59,83,0.06)] sm:p-7"
    >
      <div className="mb-5">
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#243B53]">
          Đăng nhập
        </h1>
        <p className="mt-1 text-[13.5px] text-[#64748B]">
          Đăng nhập để truy cập khóa học và lịch sử luyện tập của bạn.
        </p>
      </div>

      {portalRedirect && (
        <div
          role="alert"
          className="mb-4 rounded-[12px] border border-[#75BDEB] bg-[#F5FAFE] p-3.5 text-[13px] text-[#243B53]"
        >
          <p className="font-bold text-[#2878B8]">Tài khoản dành cho Cổng Nhân sự</p>
          <p className="mt-1 leading-relaxed">{portalRedirect.message}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {portalRedirect.safeRedirectUrl ? (
              <a
                href={portalRedirect.safeRedirectUrl}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#2878B8] px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1F6399]"
              >
                <span>Mở Cổng Nhân sự</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="text-[12px] font-semibold text-[#B93A2E]">
                Chưa cấu hình địa chỉ Cổng Nhân sự. Vui lòng liên hệ quản trị viên.
              </span>
            )}
          </div>
        </div>
      )}

      {registeredMessage && !loginError && !portalRedirect ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-[13px] text-[#065F46]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
          <span>{registeredMessage}</span>
        </div>
      ) : null}

      {loginError ? (
        <div className="mb-4 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-[13px] font-medium text-[#DC2626]">
          {loginError}
        </div>
      ) : null}

      <form id="loginForm" ref={loginFormRef} onChange={() => setLoginError('')} noValidate className="space-y-4">
        <AuthFormField
          id="login-identifier"
          label="Email hoặc tên đăng nhập"
          autoComplete="username"
          placeholder="Nhập email hoặc tên đăng nhập"
          value={loginIdentifier}
          onChange={setLoginIdentifier}
        />

        <AuthFormField
          id="login-password"
          type="password"
          label="Mật khẩu"
          autoComplete="current-password"
          placeholder="Nhập mật khẩu"
          value={loginPassword}
          onChange={setLoginPassword}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#64748B] select-none">
            <input
              type="checkbox"
              name="rememberMe"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
              className="h-4 w-4 rounded border-[#DCEAF3] accent-[#2878B8]"
            />
            <span>Ghi nhớ đăng nhập</span>
          </label>

          <Link
            to="/forgot-password"
            className="text-[13px] font-semibold text-[#2878B8] transition-colors hover:underline"
          >
            Quên mật khẩu?
          </Link>
        </div>

        <button
          type="submit"
          disabled={isLoggingIn}
          className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#2878B8] px-4 text-[14px] font-semibold text-white transition-all hover:bg-[#1F6399] disabled:cursor-not-allowed disabled:opacity-65"
        >
          {isLoggingIn ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang đăng nhập...</span>
            </>
          ) : (
            <span>Đăng nhập</span>
          )}
        </button>
      </form>

      <div className="mt-5 border-t border-[#DCEAF3] pt-4 text-center text-[13.5px] text-[#64748B]">
        Chưa có tài khoản?{' '}
        <Link
          to="/register"
          state={from ? { from: from } : undefined}
          className="font-semibold text-[#2878B8] hover:underline"
        >
          Đăng ký ngay
        </Link>
      </div>
    </section>
  )
}
