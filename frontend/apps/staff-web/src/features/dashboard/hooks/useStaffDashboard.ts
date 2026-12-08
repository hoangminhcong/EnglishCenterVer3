import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { dashboardApi } from '@/features/dashboard/api/dashboardApi'
import type { DashboardPeriod } from '@/features/dashboard/types/dashboard.types'

export function useStaffDashboard(period: DashboardPeriod = '6m') {
  return useQuery({
    queryKey: ['staff', 'dashboard', 'overview', period],
    queryFn: () => dashboardApi.getOverview(period),
    placeholderData: keepPreviousData,
  })
}
