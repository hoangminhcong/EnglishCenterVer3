import { DEMO_STUDENT_ACCOUNTS_KEY, DEMO_STUDENT_SUPERVISION_KEY, demoStudentIdentity } from '@english-center/contracts'
import { queryClient } from '@/services/api/queryClient'
import { isValidEmail, isValidVnPhone } from '@/utils/validators'
import type {
  AuthUser, LoginPayload, RegisterPayload, ForgotPasswordPayload,
  ResetPasswordPayload, ChangePasswordPayload,
} from '../types/auth.types'

export const sessionKey = 'ec_client_local_session_v1'
const resetKey = 'ec_client_local_reset_v1'
const demoUser: AuthUser = {
  ...demoStudentIdentity, role: 'student',
  accountType: 'STUDENT', portal: 'CLIENT', accountStatus: 'ACTIVE',
}

interface LocalAccount { user: AuthUser; verifier: string }
function accounts(): LocalAccount[] {
  const stored: LocalAccount[] = JSON.parse(localStorage.getItem(DEMO_STUDENT_ACCOUNTS_KEY) || '[]')
  if (!stored.some(({ user }) => user.id === demoUser.id)) {
    stored.push({ user: demoUser, verifier: '611e9f93b4c4841590b692f27579d2053a2b639cdaa9cf24b5101c53f2719901' })
  }
  return stored
}

function isSuspended(studentId: string) {
  const records: { id: string; status: string }[] = JSON.parse(localStorage.getItem(DEMO_STUDENT_SUPERVISION_KEY) || '[]')
  return records.some(record => record.id === studentId && record.status === 'suspended')
}

async function verifier(id: string, password: string) {
  const encode = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encode.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', salt: encode.encode(id), iterations: 100000, hash: 'SHA-256',
  }, key, 256)
  return Array.from(new Uint8Array(bits), n => n.toString(16).padStart(2, '0')).join('')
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

function changeVerifier(account: LocalAccount, digest: string) {
  const updated = accounts().map(a => a.user.id === account.user.id ? { ...a, verifier: digest } : a)
  localStorage.setItem(DEMO_STUDENT_ACCOUNTS_KEY, JSON.stringify(updated))
}

export const authService = {
  async restoreSession() {
    try {
      const id = sessionStorage.getItem(sessionKey) || localStorage.getItem(sessionKey)
      setUser(id && !isSuspended(id) ? accounts().find(a => a.user.id === id)?.user ?? null : null)
    } catch {
      // Public pages are available even when the browser cannot restore local data.
      setUser(null)
    }
  },

  async login({ identifier, password, rememberMe }: LoginPayload) {
    const login = identifier.trim().toLowerCase()
    if (['admin', 'sale', 'giaovu', 'giangvien'].some(name => login === name + '@ec.test')) {
      return { outcome: 'PORTAL_REDIRECT_REQUIRED', message: 'Mở cổng nhân sự để tiếp tục.' }
    }
    const account = accounts().find(({ user }) =>
      [user.username, user.email].some(value => value.toLowerCase() === login))
    if (!account || account.verifier !== await verifier(account.user.id, password)) {
      throw new Error('Tên đăng nhập hoặc mật khẩu chưa đúng.')
    }
    if (isSuspended(account.user.id) || account.user.accountStatus !== 'ACTIVE') {
      throw new Error('Tài khoản học viên đang bị khóa.')
    }
    localStorage.removeItem(sessionKey)
    sessionStorage.removeItem(sessionKey)
    const storage = rememberMe ? localStorage : sessionStorage
    storage.setItem(sessionKey, account.user.id)
    setUser(account.user)
    return { outcome: 'SUCCESS', message: 'Đăng nhập thành công.' }
  },

  async register(payload: RegisterPayload) {
    const username = payload.username.trim(), email = payload.email.trim().toLowerCase()
    const invalid = authValidators.username(username) || authValidators.email(email) ||
      authValidators.phone(payload.phone) || authValidators.passwordStrength(payload.password)
    if (invalid || !payload.fullName.trim() || payload.password !== payload.confirmPassword) {
      return { success: false, message: invalid || 'Kiểm tra họ tên và mật khẩu xác nhận.' }
    }
    const user: AuthUser = { ...demoUser, id: crypto.randomUUID(), username, email,
      fullName: payload.fullName.trim(), phone: payload.phone.trim(), createdAt: new Date().toISOString() }
    const digest = await verifier(user.id, payload.password)
    const entries = accounts()
    if (entries.some(a => a.user.username.toLowerCase() === username.toLowerCase() || a.user.email === email)) {
      return { success: false, message: 'Tên đăng nhập hoặc email đã được sử dụng.' }
    }
    entries.push({ user, verifier: digest })
    localStorage.setItem(DEMO_STUDENT_ACCOUNTS_KEY, JSON.stringify(entries))
    window.dispatchEvent(new Event('ec-directory-changed'))
    return { success: true, message: 'Đã tạo tài khoản mẫu trên trình duyệt này.' }
  },

  async requestPasswordReset({ email }: ForgotPasswordPayload) {
    const account = accounts().find(a => a.user.email === email.trim().toLowerCase())
    if (!account) return { success: false, message: 'Email chưa đăng ký trên trình duyệt này.' }
    const token = crypto.randomUUID()
    sessionStorage.setItem(resetKey, JSON.stringify({ token, id: account.user.id, expires: Date.now() + 900000 }))
    return { success: true, token, message: 'Đã tạo liên kết đặt lại mật khẩu cho tài khoản mẫu trên trình duyệt này.' }
  },

  async resetPassword({ token, newPassword, confirmPassword }: ResetPasswordPayload) {
    const request = JSON.parse(sessionStorage.getItem(resetKey) || 'null')
    const account = accounts().find(a => a.user.id === request?.id)
    if (!request || !token || request.token !== token || request.expires <= Date.now() || !account) {
      return { success: false, message: 'Liên kết đặt lại mật khẩu không còn hiệu lực.' }
    }
    const invalid = authValidators.passwordStrength(newPassword)
    if (invalid || newPassword !== confirmPassword) return { success: false, message: invalid || 'Mật khẩu xác nhận chưa khớp.' }
    changeVerifier(account, await verifier(account.user.id, newPassword))
    sessionStorage.removeItem(resetKey)
    return { success: true, message: 'Đã đổi mật khẩu.' }
  },

  async changePassword({ currentPassword, newPassword, confirmPassword }: ChangePasswordPayload) {
    const account = accounts().find(a => a.user.id === currentUser?.id)
    if (!account || await verifier(account.user.id, currentPassword) !== account.verifier) {
      return { success: false, message: 'Mật khẩu hiện tại chưa đúng.' }
    }
    const invalid = authValidators.passwordStrength(newPassword)
    if (invalid || newPassword !== confirmPassword) return { success: false, message: invalid || 'Mật khẩu xác nhận chưa khớp.' }
    changeVerifier(account, await verifier(account.user.id, newPassword))
    return { success: true, message: 'Đã đổi mật khẩu.' }
  },

  async logout() {
    localStorage.removeItem(sessionKey)
    sessionStorage.removeItem(sessionKey)
    setUser(null)
  },
}
