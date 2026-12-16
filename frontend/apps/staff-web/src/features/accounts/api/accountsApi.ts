import type { AccessScopeType, AccountRole, AccountType, StaffRole } from '@english-center/contracts'
import { staffRequest } from '@/features/auth/services/authService'

export type ManagedStatus = 'ACTIVE' | 'LOCKED' | 'DEACTIVATED'
export type ManagedAccount = {
  id: string
  fullName: string
  username: string
  email: string
  phone: string
  accountType: AccountType
  portalType: 'STAFF' | 'CLIENT'
  role: AccountRole
  scopeType: AccessScopeType | 'CLIENT'
  employeeCode?: string | null
  studentCode?: string | null
  branchId?: string | null
  branchName?: string | null
  departmentId?: string | null
  jobTitle?: string | null
  status: ManagedStatus
  mustChangePassword: boolean
  lastLoginAt?: string | null
  version: number
}

type DirectoryOption = { id: string; name: string }
type AccountsPage = {
  items: ManagedAccount[]
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
  counts: { staff: number; student: number; teachers: number; activeTeachers: number; activeStaff: number }
  branches: DirectoryOption[]
  departments: DirectoryOption[]
}
type AccountFilter = {
  accountType?: AccountType
  role?: AccountRole
  branchId?: string
  status?: ManagedStatus
  q?: string
  page?: number
  pageSize?: number
}
type StaffFields = {
  fullName: string
  role: StaffRole
  phone?: string
  branchId?: string | null
  departmentId?: string | null
  scopeType?: AccessScopeType
  jobTitle?: string
}
type RoleMatrix = {
  roles: {
    role: StaffRole
    label: string
    shortBadge: string
    defaultScopeType: AccessScopeType
    defaultLandingRoute: string
    description: string
    permissions: string[]
    accountCount: number
  }[]
  permissions: { code: string; moduleGroup: string; label: string }[]
}

const userPath = (id: string) => '/staff/users/' + encodeURIComponent(id)

export const accountsApi = {
  listRolesMatrix: () => staffRequest<RoleMatrix>('GET', '/staff/roles'),
  listAccounts(filter: AccountFilter = {}) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== '') params.set(key, String(value))
    }
    return staffRequest<AccountsPage>('GET', '/staff/users' + (params.size ? '?' + params : ''))
  },
  createStaffUser: (input: StaffFields & { username: string; email: string }) =>
    staffRequest<{ account: ManagedAccount; temporaryPassword: string }>('POST', '/staff/users', input),
  updateStaffProfile: (id: string, input: Partial<StaffFields> & { version: number }) =>
    staffRequest<ManagedAccount>('PATCH', userPath(id), input),
  lock: (id: string, version: number, reason?: string) =>
    staffRequest<ManagedAccount>('POST', userPath(id) + '/lock', { version, reason }),
  unlock: (id: string, version: number) =>
    staffRequest<ManagedAccount>('POST', userPath(id) + '/unlock', { version }),
  triggerPasswordReset: (id: string) =>
    staffRequest<{ userId: string; temporaryPassword: string; mustChangePassword: boolean }>(
      'POST', userPath(id) + '/password-reset',
    ),
}
