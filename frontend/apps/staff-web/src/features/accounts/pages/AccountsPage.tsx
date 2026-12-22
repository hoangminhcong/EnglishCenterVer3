import { accountsApi, type ManagedAccount, type ManagedStatus } from '../api/accountsApi'
import { notifyStaffAuthStateChanged } from '@/features/auth/services/authService'
import type { AccessScopeType, StaffRole } from '@english-center/contracts'
import { Modal } from '@english-center/ui'
import '@/styles/workflow.css'
import { PageHeader } from '@/shared/components/PageHeader'
import { getInitials } from '@/shared/utils/staffFormatters'
import { Link, useSearchParams } from 'react-router-dom'
import { IdCard, KeyRound, Plus, Search, ShieldCheck } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { Fragment, useEffect, useState } from 'react'
import { AccountOptionCards, OceanInput, RoleBadge, RowActionGroup } from '@/components/ui/AccountUiKit'
import { text } from '@/services/api/workflowData'
import {
  accountStates,
  staffRoles,
  tabs,
  select,
  search,
  table,
  dialog,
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
  const [item, setItem] = useState<ManagedAccount>()
  const [mode, setMode] = useState<'create' | 'edit' | 'reset' | 'status' | 'view' | ''>('')
  const [issued, setIssued] = useState<{ username: string; password: string }>()
  const [keyword, setKeyword] = useState('')
  const [branch, setBranch] = useState('')
  const [selectedRole, setSelectedRole] = useState('')
  const student = tab === 'student'
  const cache = useQueryClient()
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(q.trim()), 300)
    return () => clearTimeout(timer)
  }, [q])
  const filters = {
    accountType: student ? 'STUDENT' as const : 'STAFF' as const,
    role: student || !role ? undefined : role as StaffRole,
    status: status ? status as ManagedStatus : undefined,
    branchId: branch || undefined, q: keyword, page, pageSize: 25,
  }
  const list = useQuery({
    queryKey: ['staff', 'accounts', filters],
    queryFn: () => accountsApi.listAccounts(filters),
  })
  const matrix = useQuery({
    queryKey: ['staff', 'roles'], queryFn: accountsApi.listRolesMatrix, enabled: can('roles.view'),
  })
  const data = list.data?.items ?? []
  const total = list.data?.pagination.total ?? 0
  const accountTabs = [
    ['staff', 'Nhân sự', list.data?.counts.staff],
    ['student', 'Học viên', list.data?.counts.student],
  ] as const
  const self = !!item && item.id === user?.id
  const latest = item && data.find(account => account.id === item.id)
  const outdated = latest && item && latest.version !== item.version && (mode === 'edit' || mode === 'status')
  const roles = staffRoles.filter(([code]) =>
    self ? code === item?.role : code !== 'ADMIN' || can('accounts.grant_admin') || item?.role === 'ADMIN')
  const defaultScope = selectedRole === item?.role ? item.scopeType
    : matrix.data?.roles.find(r => r.role === selectedRole)?.defaultScopeType
  const profileMode = mode === 'create' || mode === 'edit'
  const close = () => {
    setMode('')
    setItem(undefined)
  }
  const open = (action: typeof mode, row?: ManagedAccount) => {
    save.reset()
    setItem(row)
    setSelectedRole(row?.role ?? '')
    setMode(action)
  }
  const reset = (fn: (s: string) => void) => (s: string) => {
    fn(s)
    setPage(1)
  }
  const save = useMutation({
    gcTime: 0,
    mutationFn: async (fields: Record<string, string>) => {
      if (mode === 'status' && item) {
        if (item.status === 'LOCKED') await accountsApi.unlock(item.id, item.version)
        else await accountsApi.lock(item.id, item.version, fields.reason)
      } else if (mode === 'reset' && item) {
        const result = await accountsApi.triggerPasswordReset(item.id)
        setIssued({ username: item.username, password: result.temporaryPassword })
      } else if (profileMode) {
        const profile = {
          fullName: fields.fullName!, phone: fields.phone, jobTitle: fields.jobTitle,
          role: fields.role as StaffRole, scopeType: fields.scopeType as AccessScopeType,
          branchId: fields.branchId || null, departmentId: fields.departmentId || null,
        }
        if (mode === 'edit' && item) {
          await accountsApi.updateStaffProfile(item.id, { ...profile, version: item.version })
          if (self) notifyStaffAuthStateChanged()
        } else if (mode === 'create') {
          const result = await accountsApi.createStaffUser({ ...profile, username: fields.username!, email: fields.email! })
          setIssued({ username: result.account.username, password: result.temporaryPassword })
          setPage(1)
        }
      }
      close()
    },
    onSettled: () => {
      for (const key of ['accounts', 'roles', 'dashboard', 'auth']) {
        void cache.invalidateQueries({ queryKey: ['staff', key] })
      }
    },
  })
  const branches = (list.data?.branches ?? []).map(b => [b.id, b.name] as const)
  const departments = (list.data?.departments ?? []).map(d => [d.id, d.name] as const)
  if (item?.branchId && !branches.some(([id]) => id === item.branchId)) {
    branches.push([item.branchId, item.branchName || 'Cơ sở đã ngừng hoạt động'])
  }
  if (item?.departmentId && !departments.some(([id]) => id === item.departmentId)) {
    departments.push([item.departmentId, 'Phòng ban đã ngừng hoạt động'])
  }

  return (
    <section className="wf account-admin">
      <PageHeader
        title="Quản lý tài khoản"
        className="account-page-header"
        badge={list.data && (
          <span className="count-badge account-count">
            <span className="ec-pulse-dot" aria-hidden="true" />
            {total}{' '}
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
              <button type="button" className="primary staff-action-shine" disabled={!list.data} onClick={() => open('create')}>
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
          setKeyword('')
          setBranch('')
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
          {select('Cơ sở', branch, reset(setBranch), branches, 'Tất cả cơ sở')}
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
            const locked = r.status === 'LOCKED'
            const initials = getInitials(name.trim().split(/\s+/).slice(0, 2).join(' '))

            return {
              key: r.id,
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
                      r.branchName || '—',
                      r.scopeType === 'ALL'
                        ? <span key="scope" className="font-semibold text-indigo-700">{scopeNames.ALL}</span>
                        : r.scopeType === 'CLIENT' ? 'Học viên' : scopeNames[r.scopeType],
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
                      disabled: !can('accounts.reset_password') || r.id === user?.id || r.status === 'DEACTIVATED',
                    }]),
                    {
                      label: locked ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
                      onClick: () => open('status', r),
                      disabled: !can('accounts.lock') || r.id === user?.id || r.status === 'DEACTIVATED',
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
          Trang {page} / {Math.max(1, list.data?.pagination.totalPages ?? page)}
          <button disabled={page * 25 >= total} onClick={() => setPage(page + 1)}>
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
      {issued && dialog('Mật khẩu tạm thời', () => setIssued(undefined),
        <>
          <p>Gửi thông tin này cho nhân sự qua kênh riêng. Mật khẩu chỉ hiển thị một lần và phải đổi ở lần đăng nhập tiếp theo.</p>
          <dl className="summary-values">
            <div><dt>Tên đăng nhập</dt><dd>{issued.username}</dd></div>
            <div><dt>Mật khẩu tạm</dt><dd><code className="select-all break-all">{issued.password}</code></dd></div>
          </dl>
          <div className="wf-actions">
            <button type="button" className="primary" onClick={() => setIssued(undefined)}>Đã lưu thông tin</button>
          </div>
        </>,
      )}
      {mode && mode !== 'view' && (
        <Modal
          open
          title={mode === 'create'
            ? 'Tạo hồ sơ nhân sự & tài khoản đăng nhập'
            : mode === 'edit'
              ? 'Sửa tài khoản nhân sự'
              : mode === 'reset'
                ? 'Đặt lại mật khẩu'
                : (item?.status === 'LOCKED' ? 'Mở khóa ' : 'Khóa ') + item?.fullName}
          onClose={() => { if (!save.isPending) close() }}
          maxWidthClassName="max-w-3xl"
        >
          <form key={mode + item?.version} className={`account-dialog-form ${profileMode ? 'account-profile-form' : 'space-y-4'}`} onSubmit={event => save.mutate(values(event))}>
            <div className={profileMode ? 'account-dialog-content' : 'space-y-4'}>
              {profileMode ? (
                  <div className="account-form">
                    <section aria-labelledby="account-profile-heading">
                      <h3 id="account-profile-heading" className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
                        <span className="inline-grid size-8 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700">
                          <IdCard size={16} aria-hidden="true" />
                        </span>
                        Hồ sơ nhân sự
                      </h3>
                      <div className="wf-grid">
                        <OceanInput label="Họ và tên" name="fullName" defaultValue={item?.fullName} minLength={2} maxLength={160} required />
                        <OceanInput label="Số điện thoại" name="phone" type="tel" defaultValue={item?.phone} maxLength={32} />
                        <OceanInput label="Tên đăng nhập" name="username" defaultValue={item?.username} readOnly={!!item} minLength={3} maxLength={80} autoComplete="off" required />
                        <OceanInput label="Email" name="email" type="email" defaultValue={item?.email} readOnly={!!item} maxLength={160} required />
                        {formSelect('Cơ sở công tác', 'branchId', branches, item?.branchId ?? '', false)}
                        {formSelect('Phòng ban', 'departmentId', departments, item?.departmentId ?? '', false)}
                        <OceanInput label="Chức danh" name="jobTitle" defaultValue={item?.jobTitle ?? ''} maxLength={120} />
                        {!item && <p className="self-center text-sm text-slate-600">Hệ thống sẽ cấp mật khẩu tạm sau khi tạo tài khoản.</p>}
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
                          defaultValue={item?.role ?? ''}
                          onChange={setSelectedRole}
                          className="sm:grid-cols-3 lg:grid-cols-5"
                        />
                        <AccountOptionCards
                          label="Phạm vi dữ liệu"
                          name="scopeType"
                          key={selectedRole + (defaultScope ?? '')}
                          options={self || selectedRole === 'ACCOUNTANT' ? scopes.filter(([type]) => type === 'ALL') : scopes}
                          defaultValue={defaultScope ?? ''}
                        />
                      </div>
                    </section>
                  </div>
              ) : mode === 'reset' ? (
                <p>Cấp mật khẩu tạm mới cho <strong>{item?.fullName}</strong> và đăng xuất mọi phiên của tài khoản này?</p>
              ) : item?.status === 'LOCKED' ? (
                <p>Cho phép tài khoản <strong>{item.username}</strong> đăng nhập lại?</p>
              ) : (
                <>
                  <p>Khóa tài khoản và đăng xuất tất cả các phiên đang hoạt động?</p>
                  <OceanInput label="Lý do khóa" name="reason" maxLength={200} />
                </>
              )}
              {feedback(save)}
              {outdated && !save.isPending && (
                <div className="wf-actions">
                  {!save.error && <span role="alert">Tài khoản đã thay đổi từ khi mở cửa sổ này.</span>}
                  <button type="button" onClick={() => open(mode, latest)}>Tải lại tài khoản</button>
                </div>
              )}
            </div>
            <div className={profileMode ? 'account-dialog-footer' : 'wf-actions'}>
              <button type="button" onClick={close} disabled={save.isPending}>
                Hủy
              </button>
              <button
                type="submit"
                className="primary"
                disabled={save.isPending || outdated || (mode === 'status' && item?.status === 'DEACTIVATED')}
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
