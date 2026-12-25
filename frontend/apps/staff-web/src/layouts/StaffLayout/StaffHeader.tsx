import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { rows } from '@/services/api/workflowData'
import { salesApi } from '@/features/sales/services/salesApi'
import { trainingApi } from '@/features/training/api/trainingApi'
import { localDate } from '@/features/teacher/api/teacherWorkflow'
import { useQuery } from '@tanstack/react-query'
import {
  Bell,
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UserCog,
} from 'lucide-react'
import { STAFF_ROLE_LABELS, hasPermission, isPermittedStaffRoute } from '@/services/permissions/permissions.config'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { ConfirmDialog } from '@/shared/feedback/ConfirmDialog'
import { getInitials } from '@/shared/utils/staffFormatters'

interface StaffHeaderProps {
  collapsed: boolean
  onToggleCollapse: () => void
  onOpenMobileSidebar: () => void
}

interface HeaderNotificationItem {
  id: string
  title: string
  to: string
}

export function StaffHeader({
  collapsed,
  onToggleCollapse,
  onOpenMobileSidebar,
}: StaffHeaderProps) {
  const { session, user, logout } = useStaffAuth()
  const navigate = useNavigate()
  const [notifOpen, setNotifOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const notifRef = useRef<HTMLDivElement | null>(null)
  const accountMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false)
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const menu = [notifRef.current, accountMenuRef.current].find((item) =>
          item?.querySelector('.portal-popover')?.contains(document.activeElement),
        )
        menu?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus()
        setNotifOpen(false)
        setAccountMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const {
    data: notifications = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['staff', 'header-notifications', session?.user.id, session?.role],
    enabled: Boolean(session),
    staleTime: 60_000,
    queryFn: async (): Promise<HeaderNotificationItem[]> => {
      if (!session) return []
      const items: HeaderNotificationItem[] = []
      if (session.role === 'ADMIN' && hasPermission(session, 'tests.view')) {
        const tests = await (await import('@/features/learning/api/testAuthoringApi')).testAuthoringApi.listTests()
        const count = rows({ items: tests }, 'items').filter((r) => String(r.status).toLowerCase() === 'draft').length
        if (count) items.push({ id: '/learning/tests', title: count + ' đề thi đang ở bản nháp', to: '/learning/tests' })
      }
      if (isPermittedStaffRoute(session, '/accounting/payments') && hasPermission(session, 'finance.dashboard.view')) {
        const { accountingApi } = await import('@/features/accounting/accountingApi')
        const summary = await accountingApi.overview(localDate().slice(0, 7))
        const count = summary.branches.reduce((n, b) => n + b.pendingCount, 0)
        if (count) items.push({ id: 'pending-payments', to: '/accounting/payments?status=PENDING',
          title: count + ' phiếu thu chờ duyệt trong tháng' })
      }
      if (isPermittedStaffRoute(session, '/sales/dashboard') && hasPermission(session, 'sales.leads.view')) {
        const { total } = await salesApi.leads({ bucket: 'WEB_UNASSIGNED', pageSize: 1 })
        if (total) items.push({ id: 'web-leads', to: '/sales/dashboard?bucket=WEB_UNASSIGNED', title: total + ' khách hàng từ web chờ tư vấn' })
      }
      if (isPermittedStaffRoute(session, '/academic/students?tab=queue')) {
        const { total } = await trainingApi.placementQueue({ pageSize: 1 })
        if (total) items.push({ id: '/academic/students', to: '/academic/students?tab=queue', title: total + ' hồ sơ chờ xếp lớp' })
      }
      if (session.role === 'TEACHER' && hasPermission(session, 'teacher.dashboard.view')) {
        const dashboard = await trainingApi.teacherDashboard(localDate())
        const count = dashboard.todaySessions.length
        if (count) items.push({ id: '/teacher/dashboard', to: '/teacher/dashboard', title: count + ' buổi dạy hôm nay' })
      }
      return items
    },
  })

  const visibleNotifications = notifications.filter(item => isPermittedStaffRoute(session, item.to))

  const handleConfirmLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      setConfirmLogoutOpen(false)
      navigate('/login', { replace: true, state: null })
    } finally {
      setLoggingOut(false)
    }
  }

  const roleSummary = user
    ? user.roles.length > 0
      ? user.roles.map((r) => STAFF_ROLE_LABELS[r]).join(' • ')
      : 'Nhân sự'
    : ''

  return (
    <>
      <header className="staff-topbar sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Mở menu"
            className="staff-topbar-control grid size-9 shrink-0 place-items-center rounded-xl border lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            className="staff-topbar-control hidden size-9 shrink-0 place-items-center rounded-xl border lg:grid"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          {session?.role === 'ADMIN' && (
            <span className="hidden truncate text-sm font-bold text-[#243B53] md:block">
              English Center – Cổng Quản trị & Vận hành
            </span>
          )}
        </div>

        {user && (
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <div ref={notifRef} className="staff-notifications relative">
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false)
                  setNotifOpen((prev) => !prev)
                }}
                aria-expanded={notifOpen}
                aria-label="Thông báo nhắc việc"
                className="staff-topbar-control relative grid size-9 place-items-center rounded-full border"
              >
                <Bell className="h-4 w-4" />
                {visibleNotifications.length > 0 && (
                  <span className="staff-notification-badge absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full text-[10px] font-extrabold">
                    {visibleNotifications.length}
                  </span>
                )}
              </button>

              <div
                hidden={!notifOpen}
                inert={!notifOpen}
                className="portal-popover staff-notification-popover absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border p-3"
              >
                <div className="flex items-center justify-between border-b border-[#DCEAF3] pb-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-[#243B53]">
                    Nhắc việc trực tuyến theo vai trò
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs font-semibold text-[#2878B8] hover:underline"
                  >
                    Đóng
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {isLoading && <p role="status">Đang tải nhắc việc…</p>}
                  {error && <p role="alert">{error.message}</p>}
                  {!isLoading && !error && !visibleNotifications.length && (
                    <p>Chưa có nhắc việc.</p>
                  )}
                  {visibleNotifications.map((item) => (
                    <Link
                      viewTransition
                      key={item.id}
                      to={item.to}
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-xl border border-[#EEF4F8] bg-[#F8FBFD] p-2.5 transition hover:border-[#75BDEB] hover:bg-(--tab-active)"
                    >
                      <p className="text-xs font-bold text-[#243B53]">{item.title}</p>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false)
                  setAccountMenuOpen((prev) => !prev)
                }}
                aria-label={'Tài khoản ' + user.fullName}
                aria-expanded={accountMenuOpen}
                className="staff-topbar-account flex items-center gap-2.5 rounded-2xl border py-1.5 pr-2.5 pl-2"
              >
                <span className="staff-account-avatar flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold">
                  {getInitials(user.fullName)}
                </span>
                <div className="staff-account-summary hidden min-w-0 text-left sm:block">
                  <p className="truncate text-xs font-bold leading-tight">{user.fullName}</p>
                  <p className="staff-account-role mt-0.5 flex items-center gap-1 text-[11px] font-semibold">
                    <ShieldCheck className="size-3 shrink-0" />
                    <span className="truncate">{roleSummary}</span>
                  </p>
                </div>
                <ChevronDown className="menu-chevron h-4 w-4 text-[#64748B]" />
              </button>

              <div
                hidden={!accountMenuOpen}
                inert={!accountMenuOpen}
                className="portal-popover absolute right-0 mt-2 w-64 rounded-2xl border p-2"
              >
                <div className="border-b border-[#EEF4F8] px-3 py-2.5">
                  <p className="truncate text-sm font-extrabold text-[#243B53]">{user.fullName}</p>
                  <p className="truncate text-xs text-[#64748B]">
                    {user.employeeCode || user.branchName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#2878B8]">{user.email}</p>
                </div>
                <div className="mt-1 space-y-0.5">
                  <Link
                    viewTransition
                    to="/profile"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#243B53] transition hover:bg-(--tab-active) hover:text-(--action-ink)"
                  >
                    <UserCog className="h-4 w-4 text-[#2878B8]" />
                    <span>Thông tin tài khoản</span>
                  </Link>
                  <Link
                    viewTransition
                    to="/profile?tab=password"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#243B53] transition hover:bg-(--tab-active) hover:text-(--action-ink)"
                  >
                    <KeyRound className="h-4 w-4 text-[#2878B8]" />
                    <span>Đổi mật khẩu</span>
                  </Link>
                </div>
                <div className="my-1 border-t border-[#EEF4F8]" />
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false)
                    setConfirmLogoutOpen(true)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-(--action-danger) transition hover:bg-[#FDECE9]"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Đăng xuất hệ thống</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Xác nhận đăng xuất"
        description="Bạn có chắc chắn muốn kết thúc phiên làm việc hiện tại trên cổng nhân sự English Center?"
        confirmLabel="Đăng xuất ngay"
        variant="danger"
        loading={loggingOut}
        onConfirm={handleConfirmLogout}
        onClose={() => setConfirmLogoutOpen(false)}
      />
    </>
  )
}
