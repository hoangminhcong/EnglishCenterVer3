import type { PermissionCode } from '@/types/rbac.types'
import type { ActualClassStatus } from '@/features/training/types/training.types'

export type DashboardPeriod = '3m' | '6m'
export type DashboardKpiAccent = 'sky' | 'indigo' | 'emerald' | 'amber'

export interface DashboardKpiItem {
  id: string
  label: string
  value: number
  suffix?: string
  formatCurrency?: boolean
  accentColor: DashboardKpiAccent
  subLabel: string
  targetPath: string
  requiredPermission: PermissionCode
}

export interface StaffDashboardOverview {
  period: DashboardPeriod
  kpis: DashboardKpiItem[]
  monthlyEnrollments6M: { label: string; value: number }[]
  monthlyRevenueMln6M: { label: string; value: number; formattedValue: string }[]
  studentsByCourse: { label: string; value: number; color: string }[]
  classStatusBreakdown: {
    status: Exclude<ActualClassStatus, 'paused'>
    statusLabel: string
    count: number
    tone: 'info' | 'success' | 'warning' | 'neutral'
  }[]
}
