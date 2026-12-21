import { tabs } from '@/shared/workflow'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Badge,
  DataTable,
  DataTableCell,
  DataTableContainer,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  SelectField,
} from '@english-center/ui'
import { AdminChartCard, AdminKpiCard, AnimatedNumber, PeriodSegmentedControl } from '@/components/ui/AdminMotionKit'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { cmsApi } from '@/features/content/api/cmsApi'
import { reportsApi } from '@/features/reports/api/reportsApi'
import { hasPermission } from '@/services/permissions/permissions.config'
import { PageHeader } from '@/shared/components/PageHeader'
import {
  AreaLineChart,
  DonutBreakdownChart,
  VerticalBarChart,
} from '@/shared/components/SvgCharts'
import './ReportsPage.css'

type ReportTab = 'admissions' | 'finance' | 'training' | 'test_online'

function parseReportTab(raw: string | null): ReportTab {
  if (raw === 'finance' || raw === 'training' || raw === 'test_online') return raw
  return 'admissions'
}

export function ReportsPage() {
  useDocumentTitle('Báo cáo thống kê')
  const { user } = useStaffAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseReportTab(searchParams.get('tab'))
  const canViewTests = hasPermission(user, 'tests.view')

  const [period, setPeriod] = useState<'3m' | '6m'>('6m')
  const [branchFilter, setBranchFilter] = useState('ALL')

  const switchTab = (nextTab: ReportTab) => {
    setSearchParams({ tab: nextTab }, { replace: true })
  }

  const { data: branches = [] } = useQuery({
    queryKey: ['staff', 'training', 'admin-branches'],
    queryFn: () => cmsApi.listBranches(),
  })

  const { data, isLoading, isPlaceholderData, error, refetch } = useQuery({
    queryKey: ['staff', 'reports', branchFilter, period],
    queryFn: () => reportsApi.getSummary(branchFilter, period),
    placeholderData: keepPreviousData,
  })

  if (isLoading) return <LoadingBlock label="Đang tổng hợp báo cáo thống kê..." />
  if (error || !data) {
    return (
      <ErrorBlock
        message="Không thể tải dữ liệu báo cáo."
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  const periodLabel = data.period === '3m' ? '3 tháng' : '6 tháng'
  const enrollmentCount = data.enrollmentTrend6M.reduce((sum, month) => sum + month.value, 0)
  const branchesWithAttendance = data.attendanceByBranch.filter((branch) => branch.markedCount > 0).length
  const totalTestAttempts = data.testOnlineAttemptsByCollection.reduce((sum, collection) => sum + collection.value, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Báo cáo Thống kê"
        actions={<PeriodSegmentedControl value={period} onChange={setPeriod} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy={isPlaceholderData}>
        <AdminKpiCard
          label={`Ghi danh (${periodLabel})`}
          accentColor="sky"
          to="?tab=admissions"
          valueNode={<AnimatedNumber value={enrollmentCount} suffix=" lượt" />}
        />
        <AdminKpiCard
          label={`Doanh thu ghi danh (${periodLabel})`}
          accentColor="emerald"
          to="?tab=finance"
          valueNode={<AnimatedNumber value={data.netRevenueVnd} formatCurrency />}
        />
        <AdminKpiCard
          label="Cơ sở có dữ liệu điểm danh"
          accentColor="indigo"
          to="?tab=training"
          valueNode={<AnimatedNumber value={branchesWithAttendance} suffix=" cơ sở" />}
        />
        <AdminKpiCard
          label="Lượt thi online lũy kế"
          accentColor="amber"
          to="?tab=test_online"
          valueNode={<AnimatedNumber value={totalTestAttempts} suffix=" lượt" />}
        />
      </div>

      <div className="report-controls flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="report-tabs">
          {tabs([
            ['admissions', 'Tuyển sinh & ghi danh'], ['finance', 'Doanh thu ghi danh'],
            ['training', 'Đào tạo & chuyên cần'], ['test_online', 'Luyện đề Test Online'],
          ], tab, switchTab, 'Loại báo cáo')}
        </div>
        <div className="report-branch">
          <SelectField
            id="rep-branch"
            aria-label="Lọc theo cơ sở"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'Toàn hệ thống English Center' },
              ...branches.map((b) => ({ value: b.id, label: b.shortLabel || b.name })),
            ]}
          />
        </div>
      </div>

      <div aria-busy={isPlaceholderData}>
        {tab === 'admissions' && (
          <AdminChartCard>
            <h2 className="mb-3 text-base font-bold text-[#243B53]">Số lượt ghi danh chính thức theo tháng</h2>
            <AreaLineChart
              title="Ghi danh học viên mới"
              points={data.enrollmentTrend6M}
              fillId="rep-enroll-grad"
              unitSuffix=" HV"
            />
          </AdminChartCard>
        )}

        {tab === 'finance' && (
          <AdminChartCard>
            <h2 className="mb-3 text-base font-bold text-[#243B53]">Học phí ghi danh sau ưu đãi (triệu đồng)</h2>
            <VerticalBarChart
              title="Doanh thu ghi danh sau ưu đãi"
              points={data.revenueByMonth6M}
              barGradient={['#38bdf8', '#2563eb']}
              showTooltip
            />
          </AdminChartCard>
        )}

        {tab === 'training' && (
          <AdminChartCard>
            <h2 className="mb-3 text-base font-bold text-[#243B53]">Tỷ lệ chuyên cần thực tế theo cơ sở (%)</h2>
            {data.attendanceByBranch.length === 0 ? (
              <EmptyBlock title="Không có dữ liệu cơ sở phù hợp" />
            ) : (
              <VerticalBarChart
                title="Tỷ lệ chuyên cần theo cơ sở"
                points={data.attendanceByBranch}
                barGradient={['#818cf8', '#4338ca']}
                showTooltip
              />
            )}
          </AdminChartCard>
        )}

        {tab === 'test_online' && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <AdminChartCard className="xl:col-span-5">
              <div className="mb-4">
                <h2 className="text-base font-bold text-[#243B53]">
                  Lượt thi lũy kế theo bộ đề
                </h2>
                <p className="mt-1 text-sm text-slate-600">Toàn hệ thống English Center</p>
              </div>
              <DonutBreakdownChart
                title="Phân bổ lượt luyện tập"
                centerLabel="Tổng lượt"
                slices={data.testOnlineAttemptsByCollection}
                highlightSlices
              />
            </AdminChartCard>

            <div className="min-w-0 xl:col-span-7">
              {data.topTestsTable.length === 0 ? (
                <EmptyBlock title="Chưa có đề thi nào trong ngân hàng Test Online" />
              ) : (
                <DataTableContainer>
                  <DataTable>
                    <DataTableHead>
                      <tr>
                        <DataTableHeaderCell>Mã & Đề thi</DataTableHeaderCell>
                        <DataTableHeaderCell className="whitespace-nowrap">
                          Tổng lượt làm bài
                        </DataTableHeaderCell>
                        <DataTableHeaderCell className="whitespace-nowrap">
                          Số câu soạn thảo
                        </DataTableHeaderCell>
                        <DataTableHeaderCell className="whitespace-nowrap">
                          Phiên bản & Trạng thái
                        </DataTableHeaderCell>
                      </tr>
                    </DataTableHead>
                    <tbody>
                      {data.topTestsTable.map((row) => (
                        <DataTableRow key={row.id}>
                          <DataTableCell>
                            {canViewTests ? (
                              <Link
                                to={`/learning/tests/${row.id}`}
                                className="font-bold text-[#2878B8] hover:underline"
                              >
                                {row.title}
                              </Link>
                            ) : (
                              <p className="font-bold text-[#243B53]">{row.title}</p>
                            )}
                            <code className="block text-xs whitespace-nowrap text-[#64748B]">
                              {row.code}
                            </code>
                          </DataTableCell>
                          <DataTableCell className="font-semibold whitespace-nowrap">
                            {row.attempts.toLocaleString('vi-VN')}
                          </DataTableCell>
                          <DataTableCell className="font-bold whitespace-nowrap text-[#2878B8]">
                            {row.totalQuestions} câu
                          </DataTableCell>
                          <DataTableCell className="whitespace-nowrap">
                            <Badge tone={row.status === 'published' ? 'success' : 'neutral'}>
                              v{row.versionNumber} • {row.status}
                            </Badge>
                          </DataTableCell>
                        </DataTableRow>
                      ))}
                    </tbody>
                  </DataTable>
                </DataTableContainer>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
