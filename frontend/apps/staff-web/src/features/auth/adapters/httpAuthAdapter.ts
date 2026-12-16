import { createPortalAuth, isWrongPortal } from '@english-center/api-client'
import { PERMISSION_CODES, type AuthenticatedStaffSessionDto, type PermissionCode,
  type StaffOwnProfileBundleDto, type StaffProfileDto } from '@english-center/contracts'
import { evaluatePasswordPolicy } from '@/config/passwordPolicy'
import type { AuthRepository } from '../repositories/authRepository'

const allowed = new Set<string>(PERMISSION_CODES)

function project(profile: StaffProfileDto): StaffOwnProfileBundleDto {
  const { userId, username, email, fullName, role, branchId, departmentId, scopeType } = profile
  const permissions = profile.permissions.filter((code): code is PermissionCode => allowed.has(code))
  const employee: AuthenticatedStaffSessionDto['employee'] = {
    id: profile.employeeId, employeeCode: profile.employeeCode,
    profileType: role === 'TEACHER' ? 'TEACHER' : 'EMPLOYEE',
    phone: profile.phone, email, branchId: branchId ?? '', branchName: profile.branchName ?? 'Chưa phân cơ sở',
    departmentId: departmentId ?? '', departmentName: profile.departmentName ?? 'Chưa phân phòng ban',
    jobTitle: profile.jobTitle || undefined, status: 'ACTIVE',
  }
  const session: AuthenticatedStaffSessionDto = {
    user: { id: userId, username, displayName: fullName, email, status: 'ACTIVE', lastLoginAt: profile.lastLoginAt },
    accountType: 'STAFF', portal: 'STAFF', role, roles: [role], employee, permissions,
    defaultLandingRoute: profile.defaultLandingRoute,
    scopes: Object.fromEntries(permissions.map(code => [code, {
      type: scopeType, scopeIds: scopeType === 'BRANCH' && branchId ? [branchId] : undefined,
    }])),
  }
  return {
    version: profile.version, session,
    account: { id: userId, username, email, createdAt: profile.createdAt, lastLoginAt: profile.lastLoginAt },
    employee: { ...employee, userId, fullName },
  }
}

function checkPassword(password: string, confirmation: string) {
  if (password !== confirmation) throw new Error('Mật khẩu xác nhận chưa khớp.')
  const result = evaluatePasswordPolicy(password)
  if (!result.isValid) throw new Error(result.issues[0])
}

export function createHttpAuthAdapter(expired: () => void): AuthRepository {
  const api = createPortalAuth(import.meta.env?.VITE_API_BASE_URL || '/api/v1', 'STAFF', expired)
  async function profile(expectedUserId?: string) {
    const data = await api.authorized<StaffProfileDto>('GET', '/auth/me/profile')
    if (expectedUserId && expectedUserId !== data.userId) throw new Error('Tài khoản đã thay đổi.')
    return project(data)
  }
  return {
    async login({ identifier, password, rememberMe }) {
      try {
        const user = await api.login(identifier, password, rememberMe)
        if (user.mustChangePassword) {
          return { outcome: 'PASSWORD_RESET_REQUIRED', challengeId: user.username, userId: user.userId,
            email: user.email, displayName: user.fullName, username: user.username,
            message: 'Vui lòng đổi mật khẩu trước khi tiếp tục.' }
        }
        return { outcome: 'AUTHENTICATED', session: (await profile(user.userId)).session }
      } catch (error) {
        if (!isWrongPortal(error)) throw error
        return { outcome: 'PORTAL_REDIRECT_REQUIRED', accountType: 'STUDENT', targetPortal: 'CLIENT',
          username: identifier, displayName: identifier, message: error.message }
      }
    },
    async completeFirstLoginPassword({ challengeId, currentPassword, newPassword, confirmPassword }) {
      checkPassword(newPassword, confirmPassword)
      const user = await api.firstPassword(challengeId, currentPassword, newPassword)
      return (await profile(user.userId)).session
    },
    async getCurrentUser() {
      const user = await api.current()
      return user ? (await profile(user.userId)).session : null
    },
    getMyProfileBundle: () => profile(),
    async updateOwnProfile({ phone, version }) {
      if (version === undefined) throw new Error('Vui lòng tải lại hồ sơ trước khi lưu.')
      return project(await api.authorized<StaffProfileDto>('PATCH', '/auth/me/profile', { phone, version }))
    },
    async changeOwnPassword({ currentPassword, newPassword, confirmPassword }) {
      checkPassword(newPassword, confirmPassword)
      await api.changePassword(currentPassword, newPassword)
    },
    logout: () => api.logout(),
  }
}
