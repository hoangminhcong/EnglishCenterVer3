import { tabs } from '@/shared/workflow'
import { useMemo, useState } from 'react'
import { useTrainingQuery } from '@/features/training/hooks/useTraining'
import { useSearchParams } from 'react-router-dom'
import { Eye, Search } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  DataTableCell,
  DataTableContainer,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
  EmptyBlock,
  ErrorBlock,
  InputField,
  LoadingBlock,
  Modal,
  Pagination,
  SelectField,
} from '@english-center/ui'
import { matchText, paginate } from '@english-center/utils'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cmsApi } from '@/features/content/api/cmsApi'
import { coursesApi } from '@/features/courses/api/coursesApi'
import { trainingApi } from '@/features/training/api/trainingApi'
import type { ActualTrainingClassRecord } from '@/features/training/types/training.types'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import './TrainingSupervisionPage.css'

const classStatus = {
  upcoming: 'Sắp khai giảng', open: 'Đang tuyển', full: 'Đã đủ sĩ số',
  ongoing: 'Đang học', completed: 'Đã kết thúc', cancelled: 'Đã hủy',
}

export function TrainingSupervisionPage() {
  useDocumentTitle('Tổng quan đào tạo')
  const [activeTab, setActiveTab] = useState<'actual_classes' | 'public_schedules'>(
    'actual_classes',
  )
  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState<'ALL' | 'Offline' | 'Online'>('ALL')
  const [branchFilter, setBranchFilter] = useState('ALL')
  const [courseFilter, setCourseFilter] = useState('ALL')
  const [searchParams, setSearchParams] = useSearchParams()
  const status = searchParams.get('status')
  const statusFilter = status && Object.hasOwn(classStatus, status)
    ? status
    : 'ALL'
  const [page, setPage] = useState(1)
  const [selectedClass, setSelectedClass] = useState<ActualTrainingClassRecord | null>(null)

  const {
    data: actualClasses = [],
    isLoading: loadingClasses,
    error: errorClasses,
    refetch: refetchClasses,
  } = useTrainingQuery(['actual-classes'], () => trainingApi.listActualClasses())

  const {
    data: publicSchedules = [],
    isLoading: loadingSchedules,
    error: errorSchedules,
    refetch: refetchSchedules,
  } = useTrainingQuery(['public-schedules'], trainingApi.listPublicSchedules)

  const branchQuery = useTrainingQuery(['admin-branches'], cmsApi.listBranches)
  const courseQuery = useTrainingQuery(['courses'], () => coursesApi.listCourses())
  const branches = branchQuery.data ?? []
  const courses = courseQuery.data ?? []

  const filteredClasses = useMemo(() => {
    return actualClasses.filter((cls) => {
      if (modeFilter !== 'ALL' && cls.studyMode !== modeFilter) return false
      if (branchFilter !== 'ALL' && cls.branchId !== branchFilter) return false
      if (courseFilter !== 'ALL' && cls.courseId !== courseFilter) return false
      if (statusFilter === 'upcoming') {
        if (!['upcoming', 'open', 'full'].includes(cls.status)) return false
      } else if (statusFilter !== 'ALL' && cls.status !== statusFilter) return false
      if (search.trim()) {
        return (
          matchText(cls.classCode, search) ||
          matchText(cls.courseName, search) ||
          matchText(cls.teacherName ?? '', search) ||
          matchText(cls.branchName, search)
        )
      }
      return true
    })
  }, [actualClasses, modeFilter, branchFilter, courseFilter, statusFilter, search])

  const filteredSchedules = useMemo(() => {
    return publicSchedules.filter((sch) => {
      if (modeFilter !== 'ALL' && sch.studyMode !== modeFilter) return false
      if (branchFilter !== 'ALL' && sch.branchId !== branchFilter) return false
      if (courseFilter !== 'ALL' && sch.courseId !== courseFilter) return false
      if (search.trim()) {
        return (
          matchText(sch.classCode, search) ||
          matchText(sch.courseName, search) ||
          matchText(sch.branchName, search)
        )
      }
      return true
    })
  }, [publicSchedules, modeFilter, branchFilter, courseFilter, search])

  const paginatedClasses = useMemo(
    () => paginate(filteredClasses, page, 8),
    [filteredClasses, page],
  )
  const paginatedSchedules = useMemo(
    () => paginate(filteredSchedules, page, 8),
    [filteredSchedules, page],
  )

  if (loadingClasses || loadingSchedules || branchQuery.isLoading || courseQuery.isLoading) {
    return <LoadingBlock label="Đang tải dữ liệu giám sát đào tạo..." />
  }

  if (errorClasses || errorSchedules || branchQuery.error || courseQuery.error) {
    return (
      <ErrorBlock
        message="Không thể tải dữ liệu lớp đào tạo và lịch khai giảng."
        onRetry={() => {
          void refetchClasses()
          void refetchSchedules()
          void branchQuery.refetch()
          void courseQuery.refetch()
        }}
      />
    )
  }

  return (
    <ThemedSection theme="indigo" className="space-y-5">
      <PageHeader
        title="Tổng quan Đào tạo & Lịch khai giảng"
        badge={<Badge tone="warning">Chỉ xem</Badge>}
      />

      <div className="training-tabs">
        {tabs([
          ['actual_classes', `Lớp đào tạo (${actualClasses.length})`],
          ['public_schedules', `Lịch khai giảng công khai (${publicSchedules.length})`],
        ], activeTab, (value) => {
          setActiveTab(value)
          setPage(1)
        }, 'Tổng quan đào tạo')}
      </div>

      <div className="staff-filter-panel training-toolbar border p-4">
        <div className="training-filter-grid" data-schedules={activeTab === 'public_schedules' || undefined}>
          <div className="training-search relative min-w-0">
            <Search aria-hidden="true" size={16} />
            <InputField
              id="trn-search"
              type="search"
              aria-label="Tìm theo mã lớp, khóa học hoặc giảng viên"
              placeholder="Tìm lớp, khóa học, giảng viên"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <SelectField
            id="trn-branch"
            aria-label="Cơ sở"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value)
              setPage(1)
            }}
            options={[
              { value: 'ALL', label: 'Tất cả cơ sở' },
              ...branches.map((b) => ({ value: b.id, label: b.shortLabel || b.name })),
            ]}
          />
          <SelectField
            id="trn-course"
            aria-label="Khóa học"
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value)
              setPage(1)
            }}
            options={[
              { value: 'ALL', label: 'Tất cả khóa học' },
              ...courses.map((c) => ({ value: c.id, label: c.code })),
            ]}
          />
          <SelectField
            id="trn-mode"
            aria-label="Hình thức học"
            className="section-support-field"
            value={modeFilter}
            onChange={(e) => {
              setModeFilter(e.target.value as 'ALL' | 'Offline' | 'Online')
              setPage(1)
            }}
            options={[
              { value: 'ALL', label: 'Mọi hình thức' },
              { value: 'Offline', label: 'Tại cơ sở (Offline)' },
              { value: 'Online', label: 'Trực tuyến (Online)' },
            ]}
          />
          {activeTab === 'actual_classes' && (
            <SelectField
              id="trn-status"
              aria-label="Trạng thái lớp"
              className="section-status-field"
              value={statusFilter}
              onChange={(e) => {
                const next = new URLSearchParams(searchParams)
                if (e.target.value === 'ALL') next.delete('status')
                else next.set('status', e.target.value)
                setSearchParams(next, { replace: true })
                setPage(1)
              }}
              options={[
                { value: 'ALL', label: 'Mọi trạng thái lớp' },
                ...Object.entries(classStatus).map(([value, label]) => ({
                  value, label: value === 'upcoming' ? 'Đang tuyển / Sắp mở' : label,
                })),
              ]}
            />
          )}
        </div>
      </div>

      {activeTab === 'actual_classes' ? (
        paginatedClasses.items.length === 0 ? (
          <EmptyBlock title="Không tìm thấy lớp đào tạo phù hợp" />
        ) : (
          <>
            <DataTableContainer>
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableHeaderCell className="min-w-[140px]">
                      Mã lớp
                    </DataTableHeaderCell>
                    <DataTableHeaderCell className="min-w-[200px]">
                      Cơ sở & Phòng học
                    </DataTableHeaderCell>
                    <DataTableHeaderCell className="whitespace-nowrap">
                      Giảng viên phụ trách
                    </DataTableHeaderCell>
                    <DataTableHeaderCell className="section-support-heading whitespace-nowrap">
                      Sĩ số & Tiến độ
                    </DataTableHeaderCell>
                    <DataTableHeaderCell className="section-status-heading whitespace-nowrap">
                      Chuyên cần
                    </DataTableHeaderCell>
                    <DataTableHeaderCell className="section-status-heading whitespace-nowrap">
                      Trạng thái
                    </DataTableHeaderCell>
                    <DataTableHeaderCell className="text-right whitespace-nowrap">
                      Giám sát
                    </DataTableHeaderCell>
                  </tr>
                </DataTableHead>
                <tbody>
                  {paginatedClasses.items.map((cls) => {
                    const pct =
                      cls.totalSessions > 0
                        ? Math.min(100, Math.round((cls.completedSessions / cls.totalSessions) * 100))
                        : 0
                    const scheduleDisplay =
                      cls.scheduleDays === cls.timeSlot
                        ? cls.scheduleDays
                        : `${cls.scheduleDays} (${cls.timeSlot})`
                    return (
                      <DataTableRow key={cls.id}>
                        <DataTableCell>
                          <p className="section-emphasis font-bold whitespace-nowrap">
                            {cls.classCode}
                          </p>
                        </DataTableCell>
                        <DataTableCell>
                          <p className="font-medium text-[#243B53]">{cls.branchName}</p>
                          <p className="text-xs text-[#64748B]">
                            {[cls.roomLabel, scheduleDisplay].filter(Boolean).join(' • ')}
                          </p>
                        </DataTableCell>
                        <DataTableCell className="whitespace-nowrap">
                          <p className="font-semibold text-[#243B53]">{cls.teacherName || 'Chưa phân công'}</p>
                        </DataTableCell>
                        <DataTableCell className="whitespace-nowrap">
                          <p className="section-support-text text-xs font-bold">
                            {cls.enrolledCount}/{cls.capacity} HV • Buổi {cls.completedSessions}/
                            {cls.totalSessions}
                          </p>
                          <div className="training-progress mt-1.5 h-2 w-28 overflow-hidden rounded-full">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </DataTableCell>
                        <DataTableCell className="whitespace-nowrap">
                          {cls.teachingStatus === 'UPCOMING' && !cls.attendanceCount ? (
                            <span className="text-xs text-[#64748B]">Chưa khai giảng</span>
                          ) : cls.attendanceCount > 0 ? (
                            <span className="text-xs font-bold text-[#1F7A4C]">
                              {Math.round(cls.attendanceRatePercent)}% đi học
                            </span>
                          ) : (
                            <span className="text-xs text-[#64748B]">Chưa điểm danh</span>
                          )}
                        </DataTableCell>
                        <DataTableCell className="whitespace-nowrap">
                          <Badge
                            tone={
                              cls.status === 'ongoing'
                                ? 'success'
                                : cls.status === 'upcoming'
                                  ? 'info'
                                  : 'neutral'
                            }
                          >
                            {classStatus[cls.status]}
                          </Badge>
                        </DataTableCell>
                        <DataTableCell className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelectedClass(cls)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Chi tiết</span>
                            </Button>
                          </div>
                        </DataTableCell>
                      </DataTableRow>
                    )
                  })}
                </tbody>
              </DataTable>
            </DataTableContainer>
            <Pagination
              page={paginatedClasses.page}
              totalPages={paginatedClasses.totalPages}
              onChange={setPage}
            />
          </>
        )
      ) : paginatedSchedules.items.length === 0 ? (
        <EmptyBlock title="Không tìm thấy lịch khai giảng công khai phù hợp" />
      ) : (
        <>
          <DataTableContainer>
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell className="whitespace-nowrap">
                    Mã lịch lớp
                  </DataTableHeaderCell>
                  <DataTableHeaderCell className="min-w-[200px]">
                    Khóa học & Hình thức
                  </DataTableHeaderCell>
                  <DataTableHeaderCell className="whitespace-nowrap">Cơ sở</DataTableHeaderCell>
                  <DataTableHeaderCell className="whitespace-nowrap">
                    Lịch học & Khai giảng
                  </DataTableHeaderCell>
                  <DataTableHeaderCell className="section-support-heading whitespace-nowrap">
                    Đăng ký / Chỉ tiêu
                  </DataTableHeaderCell>
                  <DataTableHeaderCell className="section-status-heading whitespace-nowrap">
                    Hiển thị Website
                  </DataTableHeaderCell>
                </tr>
              </DataTableHead>
              <tbody>
                {paginatedSchedules.items.map((sch) => (
                  <DataTableRow key={sch.id}>
                    <DataTableCell className="section-emphasis font-bold whitespace-nowrap">
                      {sch.classCode}
                    </DataTableCell>
                    <DataTableCell>
                      <p className="font-semibold text-[#243B53]">{sch.courseName}</p>
                      <p className="text-xs text-[#64748B]">
                        {sch.studyMode} • {sch.classTypeLabel}
                      </p>
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap">{sch.branchName}</DataTableCell>
                    <DataTableCell className="text-xs whitespace-nowrap">
                      <p className="font-semibold text-[#243B53]">KG: {sch.startDate}</p>
                      <p className="text-[#64748B]">
                        {sch.studyDays === sch.timeSlot
                          ? sch.studyDays
                          : `${sch.studyDays} • ${sch.timeSlot}`}
                      </p>
                    </DataTableCell>
                    <DataTableCell className="section-support-text font-bold whitespace-nowrap">
                      {sch.enrolledCount}/{sch.capacity} HV
                    </DataTableCell>
                    <DataTableCell className="whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          tone={
                            sch.status === 'open'
                              ? 'success'
                              : sch.status === 'full'
                                ? 'warning'
                                : 'info'
                          }
                        >
                          {classStatus[sch.status]}
                        </Badge>
                        {!sch.isPublished && <Badge tone="neutral">Ẩn trên Web</Badge>}
                      </div>
                    </DataTableCell>
                  </DataTableRow>
                ))}
              </tbody>
            </DataTable>
          </DataTableContainer>
          <Pagination
            page={paginatedSchedules.page}
            totalPages={paginatedSchedules.totalPages}
            onChange={setPage}
          />
        </>
      )}

      {/* Modal chi tiết lớp học (Read-only) */}
      <Modal
        open={Boolean(selectedClass)}
        title={`Hồ sơ giám sát lớp ${selectedClass?.classCode ?? ''}`}
        onClose={() => setSelectedClass(null)}
        maxWidthClassName="max-w-xl"
      >
        {selectedClass && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#DCEAF3] bg-[#F8FBFD] p-4">
              <p>
                <span className="text-[#64748B]">Khóa học:</span>{' '}
                <strong>{selectedClass.courseName}</strong>
              </p>
              <p>
                <span className="text-[#64748B]">Giảng viên:</span>{' '}
                <strong>
                  {selectedClass.teacherName || 'Chưa phân công'}
                  {selectedClass.teacherCode && ' (' + selectedClass.teacherCode + ')'}
                </strong>
              </p>
              <p>
                <span className="text-[#64748B]">Cơ sở:</span>{' '}
                <strong>{selectedClass.branchName}</strong>
              </p>
              <p>
                <span className="text-[#64748B]">Phòng học:</span>{' '}
                <strong>{selectedClass.roomLabel || '—'}</strong>
              </p>
              <p>
                <span className="text-[#64748B]">Thời gian khóa:</span>{' '}
                <strong>
                  {selectedClass.startDate} {'->'} {selectedClass.endDate || 'Chưa có lịch'}
                </strong>
              </p>
              <p>
                <span className="text-[#64748B]">Hoàn thành BTVN:</span>{' '}
                <strong>{Math.round(selectedClass.homeworkCompletionPercent)}%</strong>
              </p>
            </div>
          </div>
        )}
      </Modal>
    </ThemedSection>
  )
}
