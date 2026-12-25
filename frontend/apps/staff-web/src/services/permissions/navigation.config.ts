import type { AuthenticatedStaffSessionDto } from '@english-center/contracts'
import { canOpenStaffPage } from './permissions.config'
import { staffPages } from './staffRoutes'

export { staffPages }

export function allowedPages(session: AuthenticatedStaffSessionDto) {
  return staffPages.filter(page => canOpenStaffPage(session, page))
}

export const roleGroup = {
  ADMIN: 'Quản trị hệ thống (Admin)',
  SALES: 'Tuyển sinh (Sales CRM)',
  ACADEMIC: 'Giáo vụ & Học viên',
  TEACHER: 'Giảng viên',
  ACCOUNTANT: 'Kế toán & Tài chính',
} as const
type RouteWithIcon = Extract<(typeof staffPages)[number], { icon: string }>
export type StaffNavIconName = RouteWithIcon['icon'] | 'cms_hub' | 'learning_hub'
export interface MenuDefinition {
  key: string
  group: string
  label: string
  path: string
  end: boolean
  icon: StaffNavIconName
  children?: MenuDefinition[]
}
export function sidebarItems(session: AuthenticatedStaffSessionDto) {
  const menu: MenuDefinition[] = []
  const groups = new Map<string, MenuDefinition>()
  for (const page of allowedPages(session)) {
    if (!('icon' in page) || (page.path === '/accounts/roles' && session.permissions.includes('accounts.view'))) continue
    const item: MenuDefinition = {
      key: page.path,
      path: page.path,
      label: page.title,
      group: roleGroup[session.role],
      icon: page.icon,
      end: true,
    }
    const section = page.path.split('/')[1]
    if (section !== 'content') {
      menu.push(item)
      continue
    }
    let parent = groups.get(section)
    if (!parent) {
      parent = {
        ...item,
        key: section,
        label: 'Nội dung Website (CMS)',
        icon: 'cms_hub',
        children: [],
      }
      groups.set(section, parent)
      menu.push(parent)
    }
    parent.children?.push(item)
  }
  return menu
}
