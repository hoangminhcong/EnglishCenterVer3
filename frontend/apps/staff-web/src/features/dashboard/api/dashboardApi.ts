import { staffRequest } from '@/features/auth/services/authService'
import type { DashboardPeriod, StaffDashboardOverview } from '@/features/dashboard/types/dashboard.types'

export const dashboardApi = {
  getOverview(period: DashboardPeriod = '6m'): Promise<StaffDashboardOverview> {
    return staffRequest<StaffDashboardOverview>('GET', '/staff/dashboard/overview', undefined, {
      params: { period },
    })
  },
}
