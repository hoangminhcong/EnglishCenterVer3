// Read-only fixtures for the pending academic and sales phases. These roles cannot query /staff/users.
import type { PermissionCode, StaffEmployeeProfileDto, StaffUserAccountDto, UserRoleAssignmentDto } from '@english-center/contracts'
import { buildAuthenticatedSessionForUser, readStaffIdentityStore, readStudentSupervisionAccounts } from '../../auth/mocks/staffIdentityMockStore.ts'
import { mapScopeTypeToLegacyDataScope } from '@/types/rbac.types'
import type { ManagedAccountRecord } from '../types/accounts.types'

function mapStaffEntitiesToManagedRecord(
  account: StaffUserAccountDto,
  profile: StaffEmployeeProfileDto,
  assignments: readonly UserRoleAssignmentDto[],
  effectivePermissions: readonly PermissionCode[],
): ManagedAccountRecord {
  const roles = assignments.map((a) => a.roleId)
  const primaryRole = roles[0]
  if (!primaryRole) throw new Error('Tài khoản chưa được phân quyền.')
  const primaryScopeType = assignments[0]?.scopeType ?? 'OWN'
  const primaryScopeIds = assignments[0]?.scopeIds
  const legacyScope = mapScopeTypeToLegacyDataScope(primaryScopeType, primaryRole === 'TEACHER')
  const isTeacher = profile.profileType === 'TEACHER'

  return {
    id: account.id,
    username: account.username,
    email: account.email,
    phone: profile.phone,
    category: isTeacher ? 'TEACHER' : 'STAFF',
    role: primaryRole,
    roles,
    status: account.status === 'ACTIVE' ? 'active' : 'suspended',
    accountStatus: account.status,
    scopeType: primaryScopeType,
    scopeIds: primaryScopeIds,
    createdAt: account.createdAt,
    lastLoginAt: account.lastLoginAt ?? 'Chưa đăng nhập',
    userAccount: account,
    staffProfile: profile,
    roleAssignments: assignments,
    effectivePermissions,
    employeeProfile: isTeacher
      ? undefined
      : {
          profileId: profile.id,
          employeeCode: profile.employeeCode,
          fullName: profile.fullName,
          departmentId: profile.departmentId,
          department: profile.departmentName,
          jobTitle: profile.jobTitle,
          branchId: profile.branchId,
          branchName: profile.branchName,
          scope: legacyScope,
          joinedDate: account.createdAt.slice(0, 10),
        },
    teacherProfile: isTeacher
      ? {
          profileId: profile.id,
          teacherCode: profile.employeeCode,
          fullName: profile.fullName,
          departmentId: profile.departmentId,
          department: profile.departmentName,
          jobTitle: profile.jobTitle,
          verifiedToeicScore: profile.verifiedToeicScore,
          specializations: [...(profile.specializations ?? [])],
          assignedClassCodes: [...(profile.assignedClassCodes ?? [])],
          branchId: profile.branchId,
          branchName: profile.branchName,
        }
      : undefined,
  }
}

function buildAllManagedAccountsFromStore(): ManagedAccountRecord[] {
  const store = readStaffIdentityStore()
  const staffRecords: ManagedAccountRecord[] = []

  for (const account of store.userAccounts) {
    const profile = store.employeeProfiles.find((p) => p.userId === account.id)
    if (!profile) continue
    const assignments = store.roleAssignments.filter((r) => r.userId === account.id)
    const session = buildAuthenticatedSessionForUser(account.id, store)
    staffRecords.push(
      mapStaffEntitiesToManagedRecord(
        account,
        profile,
        assignments,
        session?.permissions ?? [],
      ),
    )
  }

  const studentSeeds = readStudentSupervisionAccounts()
  const studentRecords: ManagedAccountRecord[] = studentSeeds.map((stu) => ({
    id: stu.id,
    username: stu.username,
    email: stu.email,
    phone: stu.phone,
    category: 'STUDENT',
    role: 'STUDENT',
    roles: [],
    status: stu.status,
    accountStatus: stu.status === 'active' ? 'ACTIVE' : 'LOCKED',
    scopeType: 'OWN',
    createdAt: stu.createdAt,
    lastLoginAt: stu.lastLoginAt,
    studentProfile: stu.studentProfile,
  }))

  return [...staffRecords, ...studentRecords]
}

function getDisplayNameForAccount(record: ManagedAccountRecord): string {
  return (
    record.staffProfile?.fullName ??
    record.employeeProfile?.fullName ??
    record.teacherProfile?.fullName ??
    record.studentProfile?.fullName ??
    record.email
  )
}

function getProfileCodeForAccount(record: ManagedAccountRecord): string {
  return (
    record.staffProfile?.employeeCode ??
    record.employeeProfile?.employeeCode ??
    record.teacherProfile?.teacherCode ??
    record.studentProfile?.studentCode ??
    '—'
  )
}

export const demoDirectory = {
  async listStaffOptions(kind: 'sales' | 'teachers'): Promise<{
    id: string; fullName: string; employeeCode: string; branchName: string
  }[]> {
    const role = kind === 'sales' ? 'SALES' : 'TEACHER'
    return buildAllManagedAccountsFromStore()
      .filter(account => account.status === 'active' && (account.roles.includes(role) ||
        (kind === 'teachers' && account.category === 'TEACHER')))
      .map(account => ({
        id: account.id,
        fullName: getDisplayNameForAccount(account),
        employeeCode: getProfileCodeForAccount(account),
        branchName: account.staffProfile?.branchName ?? '',
      }))
  },

  async listAccounts(): Promise<ManagedAccountRecord[]> {
    return buildAllManagedAccountsFromStore()
  },
}
