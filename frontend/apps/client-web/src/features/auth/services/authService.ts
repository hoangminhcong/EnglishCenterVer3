import { createPortalAuth, isWrongPortal, publishSessionChange } from '@english-center/api-client'
import type { AuthSessionResponse } from '@english-center/contracts'
import { queryClient } from '@/services/api/queryClient'
import { isValidEmail, isValidVnPhone } from '@/utils/validators'
import type {
  AuthUser, LoginPayload, RegisterPayload, ForgotPasswordPayload,
  ResetPasswordPayload, ChangePasswordPayload,
} from '../types/auth.types'

export const CLIENT_AUTH_SYNC_EVENT = 'ec-client-auth-sync'
export const sessionKey = 'ec_client_auth_changed'
const api = createPortalAuth(import.meta.env?.VITE_API_BASE_URL || '/api/v1', 'CLIENT', () => setUser(null))
export const clientRequest = api.authorized
let revision = 0

function student(user: AuthSessionResponse['user']): AuthUser {
  if (!user.studentId || user.portalType !== 'CLIENT' || user.accountType !== 'STUDENT' ||
      user.role !== 'STUDENT' || user.scopeType !== 'CLIENT' || user.mustChangePassword) {
    throw new Error('Tài khoản không có quyền truy cập Cổng Học viên.')
  }
  return {
    id: user.studentId, fullName: user.fullName, username: user.username, phone: user.phone ?? '',
    email: user.email, role: 'student', accountType: 'STUDENT', portal: 'CLIENT', accountStatus: 'ACTIVE',
  }
}

function publish(user: AuthUser | null) {
  revision++
  setUser(user)
  publishSessionChange(sessionKey)
}

let currentUser: AuthUser | null = null
const listeners = new Set<() => void>()
function setUser(user: AuthUser | null) {
  if (user && (!user.id || user.id === 'guest' || user.accountType !== 'STUDENT' ||
      user.portal !== 'CLIENT' || user.accountStatus !== 'ACTIVE')) user = null
  if (currentUser?.id !== user?.id) queryClient.clear()
  currentUser = user
  for (const listener of listeners) listener()
}
export const authSessionStore = {
  getCurrentUser: () => currentUser,
  requireStudentId() {
    if (!currentUser) throw new Error('Vui lòng đăng nhập tài khoản học viên để tiếp tục.')
    return currentUser.id
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
}

export const authValidators = {
  required(value: string, emptyMessage: string): string {
    return value.trim() ? '' : emptyMessage
  },
  email(value: string): string {
    const trimmed = value.trim()
    if (!trimmed) return 'Email không được để trống.'
    return isValidEmail(trimmed) ? '' : 'Email chưa đúng định dạng.'
  },
  username(value: string): string {
    const trimmed = value.trim()
    if (!trimmed) return 'Tên đăng nhập không được để trống.'
    return /^[a-zA-Z0-9._-]{4,28}$/.test(trimmed)
      ? ''
      : 'Tên đăng nhập 4–28 ký tự, chỉ gồm chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.'
  },
  phone(value: string): string {
    const cleaned = value.replace(/\s+/g, '')
    if (!cleaned) return 'Số điện thoại không được để trống.'
    return isValidVnPhone(cleaned) ? '' : 'Số điện thoại chưa hợp lệ (VD: 0987654321).'
  },
  passwordStrength(value: string): string {
    if (!value) return 'Mật khẩu không được để trống.'
    if (value.length < 8 || !/[a-zA-Z]/.test(value) || !/\d/.test(value)) {
      return 'Mật khẩu tối thiểu 8 ký tự, bao gồm cả chữ cái và chữ số.'
    }
    return ''
  },
}

function failure(error: unknown) {
  return { success: false, message: error instanceof Error ? error.message : 'Vui lòng thử lại.' }
}

export const authService = {
  async restoreSession(synchronize = false) {
    const started = ++revision
    try {
      const user = await api.current(synchronize)
      if (revision !== started) return
      const sameStudent = user && user.studentId === currentUser?.id
      setUser(user ? student(user) : null)
      if (sameStudent && synchronize) {
        void queryClient.invalidateQueries({ queryKey: ['student-portal'] })
      }
    } catch {
      if (revision === started) setUser(null)
    }
  },

  async login({ identifier, password, rememberMe }: LoginPayload) {
    try {
      publish(student(await api.login(identifier, password, rememberMe)))
      return { outcome: 'SUCCESS', message: 'Đăng nhập thành công.' }
    } catch (error) {
      if (isWrongPortal(error)) return { outcome: 'PORTAL_REDIRECT_REQUIRED', message: error.message }
      throw error
    }
  },

  async register({ fullName, username, email, phone, password, confirmPassword }: RegisterPayload) {
    if (password !== confirmPassword) {
      return { success: false, verificationRequired: false, message: 'Mật khẩu xác nhận chưa khớp.' }
    }
    const result = await api.register({ fullName, username, email, phone, password })
    if (result.verificationRequired) {
      return { success: true, verificationRequired: true, message: result.message }
    }
    publish(student(result.user))
    return { success: true, verificationRequired: false, message: 'Đăng ký thành công.' }
  },

  async verifyRegistration(token: string) {
    if (!token.trim()) return failure(new Error('Liên kết xác nhận email không hợp lệ.'))
    try {
      const user = await api.verifyRegistration(token.trim())
      publish(student(user))
      return { success: true, message: 'Xác nhận email thành công! Đang chuyển vào khóa học của bạn...' }
    } catch (error) {
      return failure(error)
    }
  },

  async requestPasswordReset({ email }: ForgotPasswordPayload) {
    return { success: true, ...await api.forgot(email) }
  },

  async resetPassword({ token, newPassword, confirmPassword }: ResetPasswordPayload) {
    if (!token) return failure(new Error('Liên kết đặt lại mật khẩu không hợp lệ.'))
    if (newPassword !== confirmPassword) return failure(new Error('Mật khẩu xác nhận chưa khớp.'))
    try {
      const result = await api.reset(token, newPassword)
      await this.restoreSession()
      return { success: true, ...result }
    } catch (error) { return failure(error) }
  },

  async changePassword({ currentPassword, newPassword, confirmPassword }: ChangePasswordPayload) {
    if (newPassword !== confirmPassword) return failure(new Error('Mật khẩu xác nhận chưa khớp.'))
    try {
      return { success: true, ...await api.changePassword(currentPassword, newPassword) }
    } catch (error) { return failure(error) }
  },

  async logout() {
    try { await api.logout() } finally { publish(null) }
  },
}
