import { staffRequest } from '@/features/auth/services/authService'

export interface ReportsSummaryDto {
  period: '3m' | '6m'
  enrollmentTrend6M: { label: string; value: number }[]
  revenueByMonth6M: { label: string; value: number; formattedValue: string }[]
  netRevenueVnd: number
  attendanceByBranch: { label: string; value: number; formattedValue: string; markedCount: number }[]
  testOnlineAttemptsByCollection: { label: string; value: number; color: string }[]
  topTestsTable: {
    id: string
    code: string
    title: string
    attempts: number
    totalQuestions: number
    versionNumber: number
    status: string
  }[]
}

export const reportsApi = {
  getSummary(branchFilter: string, period: '3m' | '6m' = '6m'): Promise<ReportsSummaryDto> {
    return staffRequest<ReportsSummaryDto>('GET', '/staff/reports/summary', undefined, {
      params: {
        branchId: branchFilter && branchFilter !== 'ALL' ? branchFilter : undefined,
        period,
      },
    })
  },
}
