import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  Building2,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  Headset,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Newspaper,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react'
import {
  sidebarItems,
  roleGroup,
  type StaffNavIconName,
} from '@/services/permissions/navigation.config'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import type { StaffRole } from '@/types/rbac.types'

const ICON_MAP: Record<StaffNavIconName, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  accounts: Users,
  roles: KeyRound,
  courses: BookOpen,
  training: GraduationCap,
  cms_hub: Globe,
  center_info: Landmark,
  branches: Building2,
  news: Newspaper,
  achievements: Award,
  learning_hub: Layers,
  tests: FileCheck2,
  toeic_config: SlidersHorizontal,
  reports: BarChart3,
  sales_dashboard: Headset,
  sales_courses: BookOpen,
  sales_new_reg: FilePlus2,
  sales_registrations: ClipboardCheck,
  aca_students: Users,
  aca_classes: GraduationCap,
  aca_course_content: BookMarked,
  tea_dashboard: LayoutDashboard,
  tea_plans: FileText,
  tea_attendance: CheckSquare,
  tea_assignments: ClipboardList,
  tea_gradebook: FileSpreadsheet,
  tea_schedule: CalendarDays,
}

const PORTAL_SUBTITLE_BY_ROLE: Record<StaffRole, string> = {
  ADMIN: 'Admin Portal',
  SALES: 'Sales CRM Portal',

  ACADEMIC: 'Academic Portal',
  TEACHER: 'Teacher Portal',
}

interface StaffSidebarProps {
  collapsed: boolean
  mobileOpen: boolean
  onCloseMobile: () => void
}

export function StaffSidebar({ collapsed, mobileOpen, onCloseMobile }: StaffSidebarProps) {
  const { session } = useStaffAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen, onCloseMobile])

  const allowedItems = session ? sidebarItems(session) : []

  const isChildRouteActive = (childPath: string): boolean =>
    location.pathname === childPath || location.pathname.startsWith(`${childPath}/`)

  const toggleParentExpand = (key: string, currentlyOpen: boolean) => {
    setExpandedKeys((prev) => ({
      ...prev,
      [key]: !currentlyOpen,
    }))
  }

  const portalSubtitle = session
    ? PORTAL_SUBTITLE_BY_ROLE[session.role]
    : 'Staff & Operations Portal'

  const renderSidebarBody = (isCollapsedDesktop: boolean) => (
    <div className="flex h-full flex-col border-r border-[#DCEAF3] bg-white">
      <div
        className={`flex h-16 items-center border-b border-[#DCEAF3] ${
          isCollapsedDesktop ? 'justify-center px-2' : 'justify-between px-5'
        }`}
      >
        {isCollapsedDesktop ? (
          <span
            title={`English Center – ${portalSubtitle}`}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF6FD] text-sm font-black text-[#2878B8]"
          >
            <span className="text-[#F26522]">E</span>C
          </span>
        ) : (
          <div>
            <span className="block text-lg font-black uppercase tracking-tight text-[#2878B8]">
              <span className="text-[#F26522]">E</span>NGLISH CENTER
            </span>
            {session?.role !== 'ADMIN' && (
              <span className="mt-0.5 inline-block rounded-full bg-[#EAF6FD] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#2878B8]">
                {portalSubtitle}
              </span>
            )}
          </div>
        )}

        {!isCollapsedDesktop && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng menu"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#EAF6FD] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav
        aria-label="Điều hướng nghiệp vụ theo vai trò"
        className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4"
      >
        {[session ? roleGroup[session.role] : ''].map((groupName) => {
          const groupItems = allowedItems.filter((item) => item.group === groupName)
          if (groupItems.length === 0) return null

          return (
            <div key={groupName}>
              <div className="space-y-1">
                {groupItems.map((item) => {
                  const Icon = ICON_MAP[item.icon]
                  const permittedChildren = item.children ?? []

                  if (permittedChildren.length > 0) {
                    const hasActiveChild = permittedChildren.some((c) => isChildRouteActive(c.path))
                    const isOpen = expandedKeys[item.key] ?? true

                    if (isCollapsedDesktop) {
                      return (
                        <button
                          key={item.key}
                          type="button"
                          title={item.label}
                          onClick={() => {
                            const firstChild = permittedChildren[0]
                            if (firstChild) navigate(firstChild.path)
                          }}
                          className={`flex w-full items-center justify-center rounded-xl px-2 py-2 text-sm transition ${
                            hasActiveChild
                              ? 'bg-(--tab-active) font-bold text-(--action-ink)'
                              : 'font-medium text-[#243B53] hover:bg-(--tab-surface) hover:text-(--action-ink)'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                        </button>
                      )
                    }

                    return (
                      <div key={item.key} className="space-y-1">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => toggleParentExpand(item.key, isOpen)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                            hasActiveChild
                              ? 'bg-(--tab-surface) font-bold text-(--action-ink)'
                              : 'font-medium text-[#243B53] hover:bg-(--tab-surface) hover:text-(--action-ink)'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <ChevronRight className="sidebar-chevron h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                        </button>

                        <div className="sidebar-disclosure" data-open={isOpen} inert={!isOpen}>
                          <div className="sidebar-children ml-4 space-y-0.5 border-l border-[#DCEAF3] pl-2.5">
                            {permittedChildren.map((child) => {
                              const ChildIcon = ICON_MAP[child.icon]
                              return (
                                <NavLink
                                  viewTransition
                                  key={child.key}
                                  to={child.path}
                                  end={child.end}
                                  onClick={onCloseMobile}
                                  className={({ isActive }) =>
                                    `flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                                      isActive
                                        ? 'bg-(--tab-active) font-bold text-(--action-ink)'
                                        : 'font-medium text-[#475569] hover:bg-(--tab-surface) hover:text-(--action-ink)'
                                    }`
                                  }
                                >
                                  <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{child.label}</span>
                                </NavLink>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <NavLink
                      viewTransition
                      key={item.key}
                      to={item.path}
                      end={item.end}
                      title={isCollapsedDesktop ? item.label : undefined}
                      onClick={onCloseMobile}
                      className={({ isActive }) =>
                        `flex items-center rounded-xl py-2 text-sm transition ${
                          isCollapsedDesktop ? 'justify-center px-2' : 'gap-2.5 px-3'
                        } ${
                          isActive
                            ? 'bg-(--tab-active) font-bold text-(--action-ink)'
                            : 'font-medium text-[#243B53] hover:bg-(--tab-surface) hover:text-(--action-ink)'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!isCollapsedDesktop && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>
    </div>
  )

  return (
    <>
      <aside className={`hidden shrink-0 lg:block ${collapsed ? 'w-[72px]' : 'w-[254px]'}`}>
        <div className="sticky top-0 h-dvh">{renderSidebarBody(collapsed)}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#243B53]/40 backdrop-blur-[1px] lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile()
          }}
        >
          <aside className="mobile-drawer h-full w-72 max-w-[86vw] shadow-2xl">
            {renderSidebarBody(false)}
          </aside>
        </div>
      )}
    </>
  )
}
