import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { allowedPages, roleGroup } from '@/services/permissions/navigation.config'
import { resolveStaffDefaultHomePath } from '@/services/permissions/permissions.config'
import { matchPath } from 'react-router-dom'

export function StaffBreadcrumb() {
  const { pathname } = useLocation()
  const { session } = useStaffAuth()
  const pages = session ? allowedPages(session) : []
  const page = pages.find((p) => matchPath(p.path, pathname))
  const label = page?.title ?? (pathname === '/profile' ? 'Thông tin tài khoản' : '')
  const homePath = resolveStaffDefaultHomePath(session)

  return (
    <nav
      aria-label="Breadcrumb"
      className="mb-4 flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#64748B]"
    >
      <Link
        viewTransition
        to={homePath}
        className="inline-flex items-center gap-1 hover:text-[#2878B8]"
      >
        <Home className="h-3.5 w-3.5" />
        <span>English Center</span>
      </Link>

      {session && label ? (
        <>
          <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
          <span>{roleGroup[session.role]}</span>

          <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
          <span className="font-bold text-[#243B53]">{label}</span>
        </>
      ) : pathname === '/403' ? (
        <>
          <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />
          <span className="font-bold text-[#B93A2E]">403 – Hạn chế quyền truy cập</span>
        </>
      ) : null}
    </nav>
  )
}
