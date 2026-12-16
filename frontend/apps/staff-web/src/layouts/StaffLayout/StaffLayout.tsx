import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { StaffBreadcrumb } from '@/layouts/StaffLayout/StaffBreadcrumb'
import { StaffHeader } from '@/layouts/StaffLayout/StaffHeader'
import { StaffSidebar } from '@/layouts/StaffLayout/StaffSidebar'
import './StaffShell.css'

export function StaffLayout() {
  const { session } = useStaffAuth()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const { pathname } = useLocation()
  const adminArea = session?.role === 'ADMIN' ? pathname.split('/')[1] : undefined
  return (
    <div className="portal-frame flex min-h-screen bg-[#F5FAFE] text-[#243B53]" data-role={session?.role}>
      <StaffSidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="staff-workspace flex min-w-0 flex-1 flex-col" data-admin-area={adminArea}>
        <StaffHeader
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
          {session?.role === 'ADMIN' && <StaffBreadcrumb />}
          <div key={pathname} className="portal-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
