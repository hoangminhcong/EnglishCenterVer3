import { useMemo, useState } from 'react'
import { Info } from 'lucide-react'
import PageBanner from '@/components/ui/PageBanner'
import Pagination from '@/components/ui/Pagination'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/ui/StateViews'
import { getTodayIsoInVietnam, paginate } from '@/utils/format'
import { usePublicSchedules, useScheduleBranches, useScheduleReferences } from '@/features/schedules/hooks/useSchedules'
import BranchTabs from '@/features/schedules/components/BranchTabs'
import MonthSelector from '@/features/schedules/components/MonthSelector'
import ScheduleTable from '@/features/schedules/components/ScheduleTable'
import ScheduleEmptyState from '@/features/schedules/components/ScheduleEmptyState'

const PAGE_SIZE = 8
const ONLINE_REFERENCE_TAB = 'reference-online'

function getCurrentMonthInVietnam(): number {
  const monthPart = Number(getTodayIsoInVietnam().split('-')[1])
  return monthPart >= 1 && monthPart <= 12 ? monthPart : new Date().getMonth() + 1
}

export default function SchedulePage() {
  const defaultMonth = useMemo(() => getCurrentMonthInVietnam(), [])
  const branchesState = useScheduleBranches()

  const branches = useMemo(() => branchesState.data ?? [], [branchesState.data])

  const [selectedBranchId, setSelectedBranchId] = useState<string>('')
  const [selectedMonth, setSelectedMonth] = useState<number>(defaultMonth)
  const [page, setPage] = useState<number>(1)

  const referenceState = useScheduleReferences(selectedMonth)
  const referenceRows = referenceState.data ?? []
  const hasOnlineReference = referenceRows.some((row) => row.branchId === null)
  const tabs = hasOnlineReference || selectedBranchId === ONLINE_REFERENCE_TAB
    ? [...branches, { id: ONLINE_REFERENCE_TAB, shortLabel: 'TOEIC Online' }]
    : branches
  const activeBranchId = selectedBranchId || tabs[0]?.id || ''
  const activeTab = tabs.find((branch) => branch.id === activeBranchId)
  const activeBranch = branches.find((branch) => branch.id === activeBranchId)
  const isOnlineReference = activeBranchId === ONLINE_REFERENCE_TAB

  const schedulesState = usePublicSchedules(
    { branchId: activeBranchId, month: selectedMonth },
    Boolean(activeBranchId) && !isOnlineReference,
  )

  const references = referenceRows.filter((row) => row.month === selectedMonth &&
    row.branchId === (isOnlineReference ? null : activeBranchId))
  const schedules = [...(isOnlineReference ? [] : schedulesState.data ?? []), ...references]
  const paged = paginate(schedules, page, PAGE_SIZE)
  const startIndex = (paged.page - 1) * PAGE_SIZE

  const handleSelectBranch = (branchId: string) => {
    setSelectedBranchId(branchId)
    setPage(1)
  }

  const handleSelectMonth = (month: number) => {
    setSelectedMonth(month)
    setPage(1)
  }

  const isLoading = branchesState.loading || schedulesState.loading || referenceState.loading
  const errorMessage = branchesState.error ?? schedulesState.error ?? (schedules.length ? null : referenceState.error)

  return (
    <div className="ec-font bg-[#F5FAFE] pb-16">
      <PageBanner
        title="LỊCH KHAI GIẢNG"
        subtitle="Tra cứu lịch khai giảng các lớp TOEIC Trực tuyến & Offline tại hệ thống cơ sở English Center."
        image="https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=1400"
      />

      <main className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <h2 className="text-2xl font-bold tracking-tight text-[#243B53] sm:text-[28px]">
            Lịch khai giảng
          </h2>

          {activeTab && (
            <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#A7D8F5] bg-[#EAF6FD] px-3.5 py-1 text-xs font-semibold text-[#2878B8] sm:self-auto">
              <span className="h-2 w-2 rounded-full bg-[#75BDEB]" />
              <span>
                {activeTab.shortLabel} • Tháng {selectedMonth}
              </span>
            </div>
          )}
        </div>

        {isLoading && <LoadingBlock label="Đang tải lịch khai giảng..." />}

        {!isLoading && errorMessage && (
          <ErrorBlock
            message={errorMessage}
            onRetry={() => {
              branchesState.retry()
              schedulesState.retry()
              referenceState.retry()
            }}
          />
        )}

        {!isLoading && !errorMessage && tabs.length === 0 && (
          <EmptyBlock title="Chưa có lịch khai giảng." />
        )}

        {!isLoading && !errorMessage && tabs.length > 0 && (
          <section className="rounded-xl border border-[#DCEAF3] bg-white p-4 shadow-sm sm:p-6">
            <BranchTabs
              branches={tabs}
              selectedBranchId={activeBranchId}
              onSelectBranch={handleSelectBranch}
            />

            <MonthSelector selectedMonth={selectedMonth} onSelectMonth={handleSelectMonth} />

            {schedules.length === 0 ? (
              <ScheduleEmptyState
                branchLabel={activeTab?.shortLabel}
                month={selectedMonth}
                defaultMonth={defaultMonth}
                onResetToDefault={
                  selectedMonth !== defaultMonth
                    ? () => handleSelectMonth(defaultMonth)
                    : undefined
                }
              />
            ) : (
              <>
                {references.length > 0 && (
                  <p className="mb-3 rounded-lg bg-[#F5FAFE] px-4 py-3 text-sm text-[#475569]">
                    Các dòng “Tham khảo” lấy từ Zenlish. Ngày hiển thị theo ngày/tháng của nguồn. Các lớp này không nhận đăng ký trên web.
                  </p>
                )}
                <ScheduleTable
                  items={paged.items}
                  startIndex={startIndex}
                />

                <div className="mt-4 flex flex-col justify-between gap-3 rounded-lg bg-[#F5FAFE] px-4 py-3 text-xs text-[#64748B] sm:flex-row sm:items-center">
                  <span className="flex items-center gap-1.5">
                    <Info className="h-4 w-4 shrink-0 text-[#F26522]" />
                    Lịch học các lớp Cá nhân / Nhóm nhỏ có thể linh hoạt theo thời gian biểu của học viên.
                  </span>
                  {activeBranch && (
                    <span className="font-medium text-[#243B53]">{activeBranch.address}</span>
                  )}
                </div>

                <Pagination page={paged.page} totalPages={paged.totalPages} onChange={setPage} />
              </>
            )}
          </section>
        )}
      </main>

    </div>
  )
}
