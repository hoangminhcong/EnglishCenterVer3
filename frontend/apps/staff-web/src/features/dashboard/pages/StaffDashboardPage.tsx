import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Badge, ErrorBlock, LoadingBlock } from '@english-center/ui'
import { AdminChartCard, AdminKpiCard, AnimatedNumber, PeriodSegmentedControl } from '@/components/ui/AdminMotionKit'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useStaffDashboard } from '@/features/dashboard/hooks/useStaffDashboard'
import type { DashboardPeriod } from '@/features/dashboard/types/dashboard.types'
import { STAFF_ROLE_LABELS, hasPermission, isPermittedStaffRoute } from '@/services/permissions/permissions.config'
import { PageHeader } from '@/shared/components/PageHeader'
import {
  AreaLineChart,
  DonutBreakdownChart,
  VerticalBarChart,
} from '@/shared/components/SvgCharts'

const statusRowClass = 'flex min-w-0 items-center justify-between gap-3 rounded-xl border border-transparent bg-slate-50/80 px-4 py-3'

export function StaffDashboardPage() {
  useDocumentTitle('Bảng điều khiển')
  const { user } = useStaffAuth()
  const [period, setPeriod] = useState<DashboardPeriod>('6m')
  const { data, isLoading, isPlaceholderData, error, refetch } = useStaffDashboard(period)

  if (isLoading) return <LoadingBlock label="Đang tải tổng quan vận hành..." />
  if (error || !data) {
    return (
      <ErrorBlock
        message="Không thể tải dữ liệu Bảng điều khiển."
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  const enrollmentSeries =
    data.period === '3m' ? data.monthlyEnrollments6M.slice(-3) : data.monthlyEnrollments6M
  const revenueSeries =
    data.period === '3m' ? data.monthlyRevenueMln6M.slice(-3) : data.monthlyRevenueMln6M
  const canViewTraining = hasPermission(user, 'training.view')

  return (
    <div className="admin-dashboard space-y-6">
      <PageHeader
        title={`Xin chào, ${user?.fullName ?? 'Nhân sự'}`}
        badge={
          user ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
              <span aria-hidden="true" className="ec-pulse-dot size-2 shrink-0 rounded-full bg-sky-500" />
              {user.roles.map((r) => STAFF_ROLE_LABELS[r]).join(' • ') || 'Nhân sự'}
            </span>
          ) : undefined
        }
        actions={<PeriodSegmentedControl value={period} onChange={setPeriod} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy={isPlaceholderData}>
        {data.kpis.map((kpi) => (
          <AdminKpiCard
            key={kpi.id}
            label={kpi.label}
            accentColor={kpi.accentColor}
            to={hasPermission(user, kpi.requiredPermission) && isPermittedStaffRoute(user, kpi.targetPath) ? kpi.targetPath : undefined}
            valueNode={<AnimatedNumber value={kpi.value} suffix={kpi.suffix} formatCurrency={kpi.formatCurrency} />}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2" aria-busy={isPlaceholderData}>
        <AdminChartCard>
          <div className="mb-3">
            <h2 className="text-base font-bold text-[#243B53]">Xu hướng tuyển sinh theo tháng</h2>
          </div>
          <AreaLineChart
            title="Xu hướng tuyển sinh theo tháng"
            points={enrollmentSeries}
            fillId="dash-enroll-grad"
            unitSuffix=" HV"
          />
        </AdminChartCard>

        <AdminChartCard>
          <div className="mb-3">
            <h2 className="text-base font-bold text-[#243B53]">Doanh thu theo tháng (Triệu VNĐ)</h2>
          </div>
          <VerticalBarChart
            title="Doanh thu ghi danh sau ưu đãi theo tháng"
            points={revenueSeries}
            barGradient={['#38bdf8', '#2563eb']}
            showTooltip
          />
        </AdminChartCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <AdminChartCard className="lg:col-span-7">
          <div className="mb-4">
            <h2 className="text-base font-bold text-[#243B53]">Cơ cấu học viên theo khóa học</h2>
          </div>
          <DonutBreakdownChart
            title="Cơ cấu học viên theo khóa học"
            centerLabel="Học viên"
            slices={data.studentsByCourse}
            highlightSlices
          />
        </AdminChartCard>

        <AdminChartCard className="lg:col-span-5">
          <h2 className="text-base font-bold text-[#243B53]">Tình trạng lớp đào tạo</h2>

          <div className="mt-4 space-y-3">
            {data.classStatusBreakdown.map((row) => {
              const content = (
                <>
                  <span className="min-w-0 text-sm font-semibold text-[#243B53]">{row.statusLabel}</span>
                  <span className="inline-flex shrink-0 items-center gap-2">
                    <Badge tone={row.tone}>{row.count} lớp</Badge>
                    {canViewTraining && <ChevronRight className="size-4 text-sky-600" aria-hidden="true" />}
                  </span>
                </>
              )
              return canViewTraining ? (
                <Link
                  key={row.status}
                  to={`/training?status=${row.status}`}
                  className={`${statusRowClass} cursor-pointer transition-all hover:border-sky-200 hover:bg-sky-50/60`}
                >
                  {content}
                </Link>
              ) : <div key={row.status} className={statusRowClass}>{content}</div>
            })}
          </div>
        </AdminChartCard>
      </div>
    </div>
  )
}
