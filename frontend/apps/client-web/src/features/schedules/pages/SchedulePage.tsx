import { useMemo, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import PageBanner from '@/components/ui/PageBanner'
import Pagination from '@/components/ui/Pagination'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/ui/StateViews'
import { getTodayIsoInVietnam, paginate } from '@/utils/format'
import { usePublicSchedules, useScheduleBranches } from '@/features/schedules/hooks/useSchedules'
import BranchTabs from '@/features/schedules/components/BranchTabs'
import MonthSelector from '@/features/schedules/components/MonthSelector'
import ScheduleTable from '@/features/schedules/components/ScheduleTable'
import ScheduleEmptyState from '@/features/schedules/components/ScheduleEmptyState'

const PAGE_SIZE = 8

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
  const resultsRef = useRef<HTMLDivElement>(null)
  const [loadingHeight, setLoadingHeight] = useState<number>()

  const activeBranchId = selectedBranchId || branches[0]?.id || ''
  const activeBranch = branches.find((branch) => branch.id === activeBranchId)

  const schedulesState = usePublicSchedules(
    { branchId: activeBranchId, month: selectedMonth },
    Boolean(activeBranchId),
  )

  const loading = branchesState.loading || schedulesState.loading
  const schedules = schedulesState.data ?? []
  const paged = paginate(schedules, page, PAGE_SIZE)
  const startIndex = (paged.page - 1) * PAGE_SIZE

  const resetResults = () => {
    // Giữ chiều cao khung cũ trong lúc chờ lịch mới để không nhảy vị trí cuộn.
    setLoadingHeight(resultsRef.current?.offsetHeight)
    setPage(1)
  }

  const handleSelectBranch = (branchId: string) => {
    setSelectedBranchId(branchId)
    resetResults()
  }

  const handleSelectMonth = (month: number) => {
    setSelectedMonth(month)
    resetResults()
  }

  return (
    <div className="ec-font bg-[#F5FAFE] pb-16">
      <PageBanner
        title="LỊCH KHAI GIẢNG"
        subtitle="Tra cứu lịch khai giảng các lớp TOEIC Trực tuyến & Offline tại hệ thống cơ sở English Center."
      />

      <main className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <h2 className="text-2xl font-bold tracking-tight text-[#243B53] sm:text-[28px]">
            Lịch khai giảng
          </h2>

          {activeBranch && (
            <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#A7D8F5] bg-[#EAF6FD] px-3.5 py-1 text-xs font-semibold text-[#2878B8] sm:self-auto">
              <span className="h-2 w-2 rounded-full bg-[#75BDEB]" />
              <span>
                {activeBranch.shortLabel} • Tháng {selectedMonth}
              </span>
            </div>
          )}
        </div>

        {branchesState.error ? (
          <ErrorBlock message={branchesState.error} onRetry={branchesState.retry} />
        ) : !branchesState.loading && branches.length === 0 ? (
          <EmptyBlock title="Chưa có lịch khai giảng." />
        ) : (
          <section className="rounded-xl border border-[#DCEAF3] bg-white p-4 shadow-sm sm:p-6">
            {branchesState.loading ? (
              <div aria-hidden="true" className="flex gap-3 overflow-hidden border-b-[3px] border-[#75BDEB] pb-3 pt-1">
                {[1, 2, 3, 4].map((key) => (
                  <div key={key} className="h-10 w-28 shrink-0 rounded-lg bg-[#EAF6FD]" />
                ))}
              </div>
            ) : (
              <BranchTabs
                branches={branches}
                selectedBranchId={activeBranchId}
                onSelectBranch={handleSelectBranch}
              />
            )}

            <MonthSelector selectedMonth={selectedMonth} onSelectMonth={handleSelectMonth} />

            <div ref={resultsRef} aria-busy={loading}>
              {loading ? (
                <div className="grid grid-cols-1" style={{ height: loadingHeight || '14rem' }}>
                  <LoadingBlock label="Đang tải lịch khai giảng..." />
                </div>
              ) : schedulesState.error ? (
                <ErrorBlock message={schedulesState.error} onRetry={schedulesState.retry} />
              ) : schedules.length === 0 ? (
                <ScheduleEmptyState
                  branchLabel={activeBranch?.shortLabel}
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
                  <ScheduleTable items={paged.items} startIndex={startIndex} />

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
            </div>
          </section>
        )}
      </main>

    </div>
  )
}
