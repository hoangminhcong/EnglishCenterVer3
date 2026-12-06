import { findDepartmentById } from '@/config/departments.config'
import { accountsApi, getDisplayNameForAccount } from '../api/accountsApi'
import { cmsApi } from '@/features/content/api/cmsApi'
import type { AccessScopeType, StaffRole } from '@english-center/contracts'
import { matchText } from '@english-center/utils'
import '@/styles/workflow.css'
import { PageHeader } from '@/shared/components/PageHeader'
import { Link } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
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
  field,
  choices,
  formSelect,
  formActions,
  values,
  feedback,
  translated,
} from '@/shared/workflow'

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
  const filtered = records.filter((record) =>
    (record.category === 'STUDENT') === student && (!status || record.accountStatus === status) &&
    (student || !role || role === record.role) &&
    matchText([getDisplayNameForAccount(record), record.username, record.email, record.phone, record.studentProfile?.studentCode].join(' '), q))
  const data = filtered.slice((page - 1) * 25, page * 25).map((record) => ({ ...record, ...record.staffProfile,
    ...record.studentProfile, id: record.id, status: record.accountStatus, fullName: getDisplayNameForAccount(record) }))
  const save = useSave()
  const roles = staffRoles.filter(([code]) => code !== 'ADMIN' || can('accounts.grant_admin'))
  const scopeNames: Record<string, string> = {
    OWN: 'Dữ liệu cá nhân phụ trách',
    BRANCH: 'Theo cơ sở',
    TEAM: 'Theo nhóm',
    ALL: 'Toàn hệ thống',
  }
  const scopes = Object.keys(scopeNames).map((v) => [v, v + ' – ' + (scopeNames[v] || v)] as const)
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
        badge={
          <span className="count-badge">
            {filtered.length}{' '}
            {student ? 'học viên' : 'nhân sự'}
          </span>
        }
        actions={
          <>
            {can('roles.view') && (
              <Link className="access-link" to="/accounts/roles">
                <KeyRound size={14} />
                Vai trò và quyền
              </Link>
            )}
            {!student && can('accounts.create') && (
              <button className="primary" onClick={() => open('create')}>
                + Tạo tài khoản
              </button>
            )}
          </>
        }
      />
      {tabs(
        [
          ['staff', 'Nhân sự'],
          ['student', 'Học viên'],
        ],
        tab,
        (v) => {
          setParams(v === 'student' ? { tab: v } : {})
          setQ('')
          setRole('')
          setStatus('')
          setPage(1)
        },
      )}
      <div key={tab} className="tab-panel">
        <div className="wf-bar">
          {search(
            student
              ? 'Tìm tên, mã học viên, tên đăng nhập hoặc email'
              : 'Tìm họ tên, email hoặc số điện thoại',
            q,
            reset(setQ),
          )}
          {select('Trạng thái', status, reset(setStatus), accountStates, 'Tất cả')}
          {!student && select('Vai trò', role, reset(setRole), staffRoles, 'Tất cả')}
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
          data.map((r) => ({
            key: keyOf(r, 'accountId'),
            cells: [
              <>
                {text(r, 'fullName')}
                <small>{text(r, student ? 'studentCode' : 'email')}</small>
              </>,
              ...(student
                ? [
                    <>
                      {text(r, 'username')}
                      <small>{text(r, 'email')}</small>
                    </>,
                    'Cổng Học viên',
                  ]
                : [
                    text(r, 'phone'),
                    translated(text(r, 'role'), staffRoles),
                    text(r, 'branch', 'branchName', 'branchId'),
                    scopeNames[text(r, 'scopeType')] || text(r, 'scopeType'),
                  ]),
              translated(text(r, 'status'), accountStates),
              <div key="actions" className="wf-buttons">
                {student && <button onClick={() => open('view', r)}>Xem</button>}
                {!student && (
                  <>
                    <button
                      disabled={!can('accounts.update')}
                      onClick={() => open('edit', r)}
                    >
                      Sửa
                    </button>
                    <button
                      disabled={!can('accounts.reset_password')}
                      onClick={() => open('reset', r)}
                    >
                      Đặt lại mật khẩu
                    </button>
                  </>
                )}
                <button disabled={!can('accounts.lock')} onClick={() => open('status', r)}>
                  {r.status === 'LOCKED' ? 'Mở khóa' : 'Khóa'}
                </button>
              </div>,
            ],
          })),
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
      {mode &&
        mode !== 'view' &&
        item &&
        dialog(
          mode === 'create'
            ? 'Tạo hồ sơ nhân sự & tài khoản đăng nhập'
            : mode === 'edit'
              ? 'Sửa tài khoản nhân sự'
              : mode === 'reset'
                ? 'Đặt lại mật khẩu'
                : (item.status === 'LOCKED' ? 'Mở khóa ' : 'Khóa ') + text(item, 'fullName'),
          close,
          <form onSubmit={submit}>
            {['create', 'edit'].includes(mode) ? (
              branches.isLoading ? null : (
                <div className="account-form">
                  <fieldset>
                    <legend>Hồ sơ nhân sự</legend>
                    <div className="wf-grid">
                      {field('Họ và tên', 'fullName', item.fullName, 'text', true)}
                      {field('Số điện thoại', 'phone', item.phone, 'tel', true)}
                      {field('Email', 'email', item.email, 'email', true)}
                      {formSelect(
                        'Cơ sở công tác',
                        'branchId',
                        choices(rows(branches.data), 'id', 'name'),
                        text(item, 'branchId') || text((item.branch ?? {}) as Row, 'id'),
                      )}
                      {mode === 'create' &&
                        field('Mật khẩu', 'password', '', 'password', true, { minLength: 8 })}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend>Vai trò &amp; phạm vi dữ liệu</legend>
                    <div className="wf-grid">
                      {formSelect('Vai trò hệ thống', 'role', roles, text(item, 'role'))}
                      {formSelect('Phạm vi dữ liệu', 'scopeType', scopes, text(item, 'scopeType'))}
                    </div>
                  </fieldset>
                </div>
              )
            ) : mode === 'reset' ? (
              <>
                {field('Mật khẩu mới', 'newPassword', '', 'password', true, { minLength: 8 })}
                {field('Lý do', 'reason', '', 'text', true)}
              </>
            ) : (
              field('Lý do thay đổi trạng thái', 'reason', '', 'text', true, { maxLength: 200 })
            )}
            {feedback(save, branches)}
            {formActions(
              close,
              save.isPending || branches.isLoading,
              mode === 'create' ? 'Tạo tài khoản' : 'Xác nhận',
            )}
          </form>,
        )}
    </section>
  )
}
