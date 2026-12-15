import { findDepartmentById } from '@/config/departments.config'
import { STAFF_PASSWORD_POLICY } from '@/config/passwordPolicy'
import { accountsApi, getDisplayNameForAccount } from '../api/accountsApi'
import { cmsApi } from '@/features/content/api/cmsApi'
import type { AccessScopeType, StaffRole } from '@english-center/contracts'
import { Modal } from '@english-center/ui'
import { matchText } from '@english-center/utils'
import '@/styles/workflow.css'
import { PageHeader } from '@/shared/components/PageHeader'
import { getInitials } from '@/shared/utils/staffFormatters'
import { Link, useSearchParams } from 'react-router-dom'
import { IdCard, KeyRound, Plus, Search, ShieldCheck } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { Fragment, useState } from 'react'
import { AccountOptionCards, OceanInput, RoleBadge, RowActionGroup } from '@/components/ui/AccountUiKit'
import {
  useSave,
  rows,
  keyOf,
  text,
  type Row,
} from '@/services/api/workflow'
import {
  accountStates,
  staffRoles,
  tabs,
  select,
  search,
  table,
  dialog,
  choices,
  formSelect,
  values,
  feedback,
  translated,
} from '@/shared/workflow'

const scopeNames: Record<AccessScopeType, string> = {
  ALL: 'Toàn hệ thống',
  BRANCH: 'Theo cơ sở',
  OWN: 'Dữ liệu cá nhân phụ trách',
  TEAM: 'Theo nhóm',
}
const scopes = Object.entries(scopeNames)

export function AccountsPage() {
  const { can, user } = useStaffAuth()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'student' ? 'student' : 'staff',
    [q, setQ] = useState(''),
    [status, setStatus] = useState(''),
    [role, setRole] = useState(''),
    [page, setPage] = useState(1)
  const [item, setItem] = useState<Row | null>(null),
    [mode, setMode] = useState('')
  const student = tab === 'student'
  const list = useQuery({ queryKey: ['staff', 'accounts'], queryFn: accountsApi.listAccounts })
  const branches = useQuery({ queryKey: ['staff', 'branches', 'active'], queryFn: cmsApi.listActiveBranches })
  const records = list.data ?? []
  const studentCount = records.filter((record) => record.category === 'STUDENT').length
  const accountTabs = [
    ['staff', 'Nhân sự', records.length - studentCount],
    ['student', 'Học viên', studentCount],
  ] as const
  const filtered = records.filter((record) =>
    (record.category === 'STUDENT') === student && (!status || record.accountStatus === status) &&
    (student || !role || role === record.role) &&
    matchText([getDisplayNameForAccount(record), record.username, record.email, record.phone, record.studentProfile?.studentCode].join(' '), q))
  const data = filtered.slice((page - 1) * 25, page * 25).map((record) => ({ ...record, ...record.staffProfile,
    ...record.studentProfile, id: record.id, status: record.accountStatus, fullName: getDisplayNameForAccount(record) }))
  const save = useSave()
  const roles = staffRoles.filter(([code]) => code !== 'ADMIN' || can('accounts.grant_admin'))
  const profileMode = mode === 'create' || mode === 'edit'
  const close = () => {
    setMode('')
    setItem(null)
  }
  const open = (action: string, row: Row = {}) => {
    save.reset()
    setItem(row)
    setMode(action)
  }
  const reset = (fn: (s: string) => void) => (s: string) => {
    fn(s)
    setPage(1)
  }
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    const data = values(e)
    if (!user) return
    const id = text(item ?? {}, 'id')
    const actor = { userId: user.id, fullName: user.fullName, permissions: user.permissions, roles: user.roles }
    save.mutate(async () => {
      if (mode === 'status') return accountsApi.setStaffAccountStatus(actor, {
        userId: id, nextStatus: ['LOCKED', 'DISABLED'].includes(String(item?.status)) ? 'ACTIVE' : 'LOCKED',
        reason: data.reason })
      if (mode === 'reset') return accountsApi.triggerPasswordReset(actor, { userId: id,
        mode: 'ISSUE_TEMP_PASSWORD', temporaryPassword: data.newPassword, reason: data.reason })
      const original = records.find((r) => r.id === id)?.staffProfile
      const suffix = crypto.randomUUID().slice(0, 8)
      const role = data.role as StaffRole
      const profileType = role === 'TEACHER' ? 'TEACHER' : 'EMPLOYEE'
      const defaultDepartment: Record<StaffRole, string> = {
        ADMIN: 'dept-board', SALES: 'dept-sales',
        ACADEMIC: 'dept-academic', TEACHER: 'dept-teaching',
      }
      const departmentId = original && findDepartmentById(original.departmentId)?.applicableProfileTypes.includes(profileType)
        ? original.departmentId : defaultDepartment[role]
      const profile = { fullName: data.fullName, email: data.email, phone: data.phone,
        branchId: data.branchId, departmentId,
        employeeCode: original?.employeeCode ?? 'NV-' + suffix,
        profileType: role === 'TEACHER' ? 'TEACHER' as const : 'EMPLOYEE' as const }
      const authorization = { role, scopeType: data.scopeType as AccessScopeType,
        scopeIds: data.scopeType === 'BRANCH' ? [data.branchId] : undefined }
      if (mode === 'edit') return accountsApi.updateStaffProfile(actor,
        { userId: id, profile: { ...profile, status: original?.status ?? 'ACTIVE' } }, authorization)
      return accountsApi.createStaffUser(actor, { profile, authorization, account: {
        username: 'nv.' + suffix, loginEmail: data.email, provisioningMethod: 'TEMPORARY_PASSWORD',
        temporaryPassword: data.password, confirmTemporaryPassword: data.password, initialStatus: 'ACTIVE',
        mustChangePasswordOnFirstLogin: false } })
    },
      { onSuccess: close },
    )
  }
  return (
    <section className="wf account-admin">
      <PageHeader
        title="Quản lý tài khoản"
        className="account-page-header"
        badge={list.data && (
          <span className="count-badge account-count">
            <span className="ec-pulse-dot" aria-hidden="true" />
            {filtered.length}{' '}
            {student ? 'học viên' : 'nhân sự'}
          </span>
        )}
        actions={
          <>
            {can('roles.view') && (
              <Link className="access-link" to="/accounts/roles">
                <KeyRound size={14} aria-hidden="true" />
                Vai trò và quyền
              </Link>
            )}
            {!student && can('accounts.create') && (
              <button type="button" className="primary staff-action-shine" onClick={() => open('create')}>
                <Plus size={16} aria-hidden="true" />
                Tạo tài khoản
              </button>
            )}
          </>
        }
      />
      {tabs(
        accountTabs.map(([value, label, count]) => [
          value,
          <Fragment key={value}>
            <span>{label}</span>
            {list.data && <span className="account-tab-count">{count}</span>}
          </Fragment>,
        ] as const),
        tab,
        (v) => {
          setParams(v === 'student' ? { tab: v } : {})
          setQ('')
          setRole('')
          setStatus('')
          setPage(1)
        },
        'Loại tài khoản',
      )}
      <div key={tab} className="tab-panel">
        <div className="wf-bar account-filters" data-student={student || undefined}>
          {search(
            student
              ? 'Tìm tên, mã học viên, tên đăng nhập hoặc email'
              : 'Tìm họ tên, email hoặc số điện thoại',
            q,
            reset(setQ),
            {
              icon: <Search size={16} aria-hidden="true" />,
              placeholder: student ? 'Nhập tên, mã học viên hoặc email' : 'Nhập họ tên, email hoặc SĐT',
            },
          )}
          {select('Trạng thái', status, reset(setStatus), accountStates, 'Tất cả trạng thái')}
          {!student && select('Vai trò', role, reset(setRole), staffRoles, 'Tất cả vai trò')}
        </div>
        {feedback(list)}
        {table(
          student
            ? [
                'Họ tên / Mã học viên',
                'Tên đăng nhập / Email',
                'Cổng truy cập',
                'Trạng thái',
                'Thao tác',
              ]
            : [
                'Họ tên / Email',
                'Điện thoại',
                'Vai trò',
                'Cơ sở',
                'Phạm vi',
                'Trạng thái',
                'Thao tác',
              ],
          data.map((r) => {
            const name = r.fullName
            const locked = r.status === 'LOCKED' || r.status === 'DISABLED'
            const initials = getInitials(name.trim().split(/\s+/).slice(0, 2).join(' '))

            return {
              key: keyOf(r, 'accountId'),
              cells: [
                <div key="identity" className="flex min-w-40 items-center gap-2.5">
                  <span aria-hidden="true" className="account-table-avatar grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-sky-100 to-indigo-100 text-xs font-bold text-sky-700 ring-1 ring-sky-200/70">
                    {initials}
                  </span>
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="block font-semibold text-sky-800">{name}</span>
                    <small className="whitespace-nowrap">
                      {student
                        ? <span className="font-semibold text-indigo-700">{text(r, 'studentCode')}</span>
                        : text(r, 'email')}
                    </small>
                  </div>
                </div>,
                ...(student
                  ? [
                      <Fragment key="login">
                        {text(r, 'username')}
                        <small className="whitespace-nowrap">{text(r, 'email')}</small>
                      </Fragment>,
                      'Cổng Học viên',
                    ]
                  : [
                      text(r, 'phone'),
                      <RoleBadge key="role" role={r.role} />,
                      text(r, 'branch', 'branchName', 'branchId'),
                      r.scopeType === 'ALL'
                        ? <span key="scope" className="font-semibold text-indigo-700">{scopeNames.ALL}</span>
                        : scopeNames[r.scopeType] ?? text(r, 'scopeType'),
                    ]),
                r.status === 'ACTIVE' ? (
                  <span key="status" className="account-active-status inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-emerald-700">
                    <span className="ec-pulse-dot" aria-hidden="true" />
                    Hoạt động
                  </span>
                ) : translated(text(r, 'status'), accountStates),
                <RowActionGroup
                  key="actions"
                  name={name}
                  primary={student
                    ? { label: 'Xem', onClick: () => open('view', r) }
                    : { label: 'Sửa', onClick: () => open('edit', r), disabled: !can('accounts.update') }}
                  actions={[
                    ...(student ? [] : [{
                      label: 'Đặt lại mật khẩu',
                      onClick: () => open('reset', r),
                      disabled: !can('accounts.reset_password'),
                    }]),
                    {
                      label: locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
                      onClick: () => open('status', r),
                      disabled: !can('accounts.lock'),
                      danger: !locked,
                    },
                  ]}
                />,
              ],
            }
          }),
        )}
        <div className="wf-pagination">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Trước
          </button>
          Trang {page}
          <button disabled={page * 25 >= filtered.length} onClick={() => setPage(page + 1)}>
            Sau
          </button>
        </div>
      </div>
      {mode === 'view' &&
        item &&
        dialog(
          'Chi tiết tài khoản học viên',
          close,
          <>
            <dl className="summary-values">
              {[
                ['Họ và tên', text(item, 'fullName')],
                ['Mã học viên', text(item, 'studentCode')],
                ['Tên đăng nhập', text(item, 'username')],
                ['Email', text(item, 'email')],
                ['Cổng truy cập', 'Cổng Học viên'],
                ['Trạng thái', translated(text(item, 'status'), accountStates)],
                ...(text(item, 'statusReason', 'reason')
                  ? [['Lý do thay đổi gần nhất', text(item, 'statusReason', 'reason')]]
                  : []),
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || '—'}</dd>
                </div>
              ))}
            </dl>
            <div className="wf-actions">
              <button type="button" onClick={close}>
                Đóng
              </button>
            </div>
          </>,
        )}
      {mode && mode !== 'view' && item && (
        <Modal
          open
          title={mode === 'create'
            ? 'Tạo hồ sơ nhân sự & tài khoản đăng nhập'
            : mode === 'edit'
              ? 'Sửa tài khoản nhân sự'
              : mode === 'reset'
                ? 'Đặt lại mật khẩu'
                : (item.status === 'LOCKED' || item.status === 'DISABLED' ? 'Mở khóa ' : 'Khóa ') + text(item, 'fullName')}
          onClose={close}
          maxWidthClassName="max-w-3xl"
        >
          <form key={mode} className={`account-dialog-form ${profileMode ? 'account-profile-form' : 'space-y-4'}`} onSubmit={submit}>
            <div className={profileMode ? 'account-dialog-content' : 'space-y-4'}>
              {profileMode ? (
                branches.isLoading ? null : (
                  <div className="account-form">
                    <section aria-labelledby="account-profile-heading">
                      <h3 id="account-profile-heading" className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
                        <span className="inline-grid size-8 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700">
                          <IdCard size={16} aria-hidden="true" />
                        </span>
                        Hồ sơ nhân sự
                      </h3>
                      <div className="wf-grid">
                        <OceanInput label="Họ và tên" name="fullName" defaultValue={text(item, 'fullName')} autoComplete="name" required />
                        <OceanInput label="Số điện thoại" name="phone" type="tel" defaultValue={text(item, 'phone')} autoComplete="tel" required />
                        <OceanInput label="Email" name="email" type="email" defaultValue={text(item, 'email')} autoComplete="email" required />
                        {formSelect(
                          'Cơ sở công tác',
                          'branchId',
                          choices(rows(branches.data), 'id', 'name'),
                          text(item, 'branchId') || text((item.branch ?? {}) as Row, 'id'),
                        )}
                        {mode === 'create' && (
                          <div className="wf-wide">
                            <OceanInput label="Mật khẩu" name="password" type="password" autoComplete="new-password" minLength={STAFF_PASSWORD_POLICY.minLength} required />
                          </div>
                        )}
                      </div>
                    </section>
                    <section aria-labelledby="account-authorization-heading">
                      <h3 id="account-authorization-heading" className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
                        <span className="inline-grid size-8 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700">
                          <ShieldCheck size={16} aria-hidden="true" />
                        </span>
                        Vai trò &amp; phạm vi dữ liệu
                      </h3>
                      <div className="space-y-4">
                        <AccountOptionCards
                          label="Vai trò hệ thống"
                          name="role"
                          options={roles}
                          defaultValue={text(item, 'role')}
                          className="sm:grid-cols-4"
                        />
                        <AccountOptionCards
                          label="Phạm vi dữ liệu"
                          name="scopeType"
                          options={scopes}
                          defaultValue={text(item, 'scopeType')}
                        />
                      </div>
                    </section>
                  </div>
                )
              ) : mode === 'reset' ? (
                <>
                  <OceanInput label="Mật khẩu mới" name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
                  <OceanInput label="Lý do" name="reason" required />
                </>
              ) : (
                <OceanInput label="Lý do thay đổi trạng thái" name="reason" maxLength={200} required />
              )}
              {feedback(save, branches)}
            </div>
            <div className={profileMode ? 'account-dialog-footer' : 'wf-actions'}>
              <button type="button" onClick={close} disabled={save.isPending || branches.isLoading}>
                Hủy
              </button>
              <button
                type="submit"
                className="primary"
                disabled={save.isPending || branches.isLoading}
              >
                {save.isPending ? 'Đang lưu…' : mode === 'create' ? 'Tạo tài khoản' : 'Xác nhận'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
