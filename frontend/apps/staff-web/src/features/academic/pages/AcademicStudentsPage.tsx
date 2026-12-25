import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useAcademicCourses } from '@/features/courses/hooks/useAcademicCourses'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery, useTrainingSave } from '@/features/training/hooks/useTraining'
import { keyOf, rows, object, text, asMoney, type Row } from '@/services/api/workflowData'
import {
  feedback,
  table,
  tabs,
  search,
  select,
  choices,
  dialog,
  formActions,
  translated,
} from '@/shared/workflow'

const academicStatuses = [
  ['ASSIGNED', 'Đã xếp'],
  ['STUDYING', 'Đang học'],
  ['ON_HOLD', 'Bảo lưu'],
  ['STOPPED', 'Ngừng học'],
] as const

const commitments = [
  ['VALID', 'Còn'],
  ['LOST', 'Mất'],
] as const

const commitmentLabels = [
  ['VALID', 'Còn'],
  ['LOST', 'Mất'],
  ['UNDETERMINED', 'Chưa xác định'],
] as const

export function AcademicStudentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { can } = useStaffAuth()
  const canViewQueue = can('class-placement.view')
  const tab = !canViewQueue || searchParams.get('tab') === 'students' ? 'students' : 'queue'
  const [q, setQ] = useState(''),
    [branch, setBranch] = useState(''),
    [filter, setFilter] = useState(''),
    [page, setPage] = useState(1)
  const [row, setRow] = useState<Row | null>(null),
    [action, setAction] = useState(''),
    [commit, setCommit] = useState(''),
    [target, setTarget] = useState(''),
    [course, setCourse] = useState(''),
    [campus, setCampus] = useState(''),
    [shift, setShift] = useState(''),
    [preview, setPreview] = useState<Row | null>(null),
    [token, setToken] = useState('')

  const queue = tab === 'queue'
  const queryParams = {
    q: q || undefined,
    branchId: branch || undefined,
    ...(queue ? { commitment: filter || undefined } : { status: filter || undefined }),
    page,
    pageSize: 25,
  }
  const list = useTrainingQuery(
    [queue ? 'placement-queue' : 'students', queryParams],
    () => (queue ? trainingApi.placementQueue(queryParams) : trainingApi.academicStudents(queryParams)),
  )
  const placing = action === 'place' && !!row
  const branches = useTrainingQuery(['branches'], trainingApi.branches, queue || placing)
  const courses = useAcademicCourses('CLASS_CREATE', placing)
  const slots = useTrainingQuery(['slots'], trainingApi.slots, placing)
  const availableParams = {
    tab: 'CLASSES',
    courseId: course || undefined,
    branchId: campus || undefined,
    scheduleId: shift || undefined,
    availableOnly: true,
  }
  const available = useTrainingQuery(
    ['placement-classes', availableParams],
    () => trainingApi.academicClasses(availableParams),
    placing && !preview,
  )

  const data = rows(list.data)
  const totalPages = Math.max(1, list.data?.pagination?.totalPages ?? 1)
  const save = useTrainingSave()

  function switchTab(next: string) {
    setSearchParams({ tab: next }, { replace: true })
    setFilter('')
    setQ('')
    setBranch('')
    setPage(1)
  }

  function open(r: Row, mode: string) {
    setRow(r)
    setAction(mode)
    setCommit(text(r, 'commitment'))
    setTarget('')
    setCourse(text(r, 'targetCourseId', 'courseId'))
    setCampus(text(r, 'desiredBranchId', 'branchId'))
    setShift(text(r, 'scheduleId'))
    setPreview(null)
    setToken(crypto.randomUUID())
    save.reset()
  }

  const close = () => {
    setRow(null)
    setAction('')
    setPreview(null)
  }

  const submit = () => {
    if (!row) return
    const queueId = keyOf(row, 'queueId'),
      enrollmentId = text(row, 'enrollmentId')
    if (action === 'commit') {
      save.mutate(
        () =>
          trainingApi.updateQueueCommitment(queueId, {
            commitment: commit,
            version: row.version,
          }),
        { onSuccess: close },
      )
      return
    }
    if (action === 'hold') {
      save.mutate(
        () =>
          trainingApi.resolveHoldRequest(text(row, 'requestId'), {
            decision: 'APPROVE_HOLD',
            version: row.requestVersion ?? row.version,
          }),
        { onSuccess: close },
      )
      return
    }
    if (!preview) {
      save.mutate(
        () =>
          trainingApi.previewPlacement({
            ...(queue ? { queueId } : { enrollmentId }),
            targetClassId: target,
          }),
        { onSuccess: (r) => setPreview(object(r)) },
      )
      return
    }
    save.mutate(
      () =>
        queue
          ? trainingApi.confirmPlacement(
              { queueId, targetClassId: target, version: preview.version },
              token,
            )
          : trainingApi.transferClass({
              enrollmentId,
              fromClassId: text(preview, 'fromClassId') || text(row, 'classId'),
              toClassId: target,
              version: preview.version,
            }),
      { onSuccess: close },
    )
  }

  return (
    <ThemedSection as="section" theme="teal" className="wf academic-page">
      <PageHeader title="Quản lý học viên" />
      {canViewQueue && tabs(
        [
          ['students', 'Học viên'],
          ['queue', 'Học viên cần xếp lớp'],
        ],
        tab,
        switchTab,
        'Nhóm học viên',
      )}
      <div key={tab} className="tab-panel">
        <div className="wf-bar staff-filter-panel">
          {search(
            'Tìm học viên theo tên',
            q,
            (v) => {
              setQ(v)
              setPage(1)
            },
            { icon: <Search size={16} aria-hidden="true" /> },
          )}
          {queue &&
            select(
              'Cơ sở',
              branch,
              (v) => {
                setBranch(v)
                setPage(1)
              },
              choices(rows(branches.data), 'id', 'name'),
              'Tất cả',
            )}
          {select(
            queue ? 'Cam kết' : 'Trạng thái học',
            filter,
            (v) => {
              setFilter(v)
              setPage(1)
            },
            queue ? commitments : academicStatuses,
            'Tất cả',
          )}
          {queue && (
            <button type="button" className="section-row-action" onClick={() => switchTab('students')}>
              Xem trang Học viên
            </button>
          )}
        </div>
        {feedback(list, branches)}
        {table(
          queue
            ? [
                { label: 'Họ tên', tone: 'emphasis' },
                'Số điện thoại',
                { label: 'Khóa học mong muốn', tone: 'support' },
                'Hình thức đăng ký',
                'Cơ sở cũ',
                'Cơ sở mong muốn',
                'Ca học',
                { label: 'Cam kết', tone: 'status' },
                { label: 'Trạng thái', tone: 'status' },
                'Duyệt',
                'Xếp lớp',
                'Sửa cam kết',
              ]
            : [
                { label: 'Họ tên', tone: 'emphasis' },
                'Số điện thoại',
                { label: 'Mã lớp', tone: 'support' },
                'Hình thức đăng ký',
                { label: 'Trạng thái', tone: 'status' },
                { label: 'Cam kết', tone: 'status' },
                'Hành động',
              ],
          data.map((r) => {
            const queueKind = text(r, 'queueType')
            const registration = r.kind === 'SINGLE'
              ? text(r, queue ? 'targetCourseName' : 'courseName')
              : text(r, 'comboName')
            const hold = queueKind === 'HOLD'
            return {
              key: keyOf(r, queue ? 'queueId' : 'enrollmentId'),
              cells: [
                text(r, 'fullName'),
                text(r, 'phone'),
                ...(queue
                  ? [
                      text(r, 'targetCourseName'),
                      registration,
                      text(r, 'previousBranch'),
                      text(r, 'desiredBranchName') || '—',
                      text(r, 'scheduleLabel') || '—',
                      translated(text(r, 'commitment'), commitmentLabels),
                      translated(queueKind, [
                        ['NEW', 'Đăng ký mới'],
                        ['HOLD', 'Bảo lưu'],
                        ['CONTINUE', 'Học tiếp'],
                        ['RETAKE', 'Học lại'],
                        ['RETURN', 'Bảo lưu quay lại học'],
                      ]),
                    ]
                  : [
                      text(r, 'classCode'),
                      registration,
                      translated(text(r, 'academicStatus'), academicStatuses),
                      translated(text(r, 'commitment'), commitmentLabels),
                    ]),
                ...(queue
                  ? [
                      hold ? (
                        <button
                          type="button"
                          className="section-row-action"
                          disabled={!r.canApprove || !r.requestId}
                          onClick={() => open(r, 'hold')}
                        >
                          Duyệt bảo lưu
                        </button>
                      ) : (
                        '—'
                      ),
                      !hold && r.canPlace ? (
                        <button
                          type="button"
                          className="section-row-action"
                          onClick={() => open(r, 'place')}
                        >
                          Xếp lớp
                        </button>
                      ) : (
                        '—'
                      ),
                      <button
                        key="commit"
                        type="button"
                        className="section-row-action"
                        onClick={() => open(r, 'commit')}
                      >
                        Sửa cam kết
                      </button>,
                    ]
                  : [
                      <button
                        key="place"
                        type="button"
                        className="section-row-action"
                        disabled={r.academicStatus !== 'ASSIGNED' || !r.canReassign}
                        title={r.academicStatus === 'STUDYING' ? 'Không thể xếp lại lớp từ ngày khai giảng' : undefined}
                        onClick={() => open(r, 'place')}
                      >
                        Xếp lại lớp
                      </button>,
                    ]),
              ],
            }
          }),
        )}
        <div className="wf-pagination">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Trước
          </button>
          Trang {page} / {totalPages}
          <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Sau
          </button>
        </div>
      </div>
      {row &&
        dialog(
          action === 'commit'
            ? 'Sửa cam kết'
            : action === 'hold'
              ? 'Duyệt bảo lưu'
              : preview
                ? 'Kiểm tra thông tin xếp lớp'
                : 'Chọn lớp',
          close,
          <form
            key={action}
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            {action === 'place' && (
              <ol
                className="placement-steps"
                data-preview={!!preview}
                aria-label="Các bước xếp lớp"
              >
                <li aria-current={!preview ? 'step' : undefined}>1. Chọn lớp học</li>
                <li aria-current={preview ? 'step' : undefined}>2. Kiểm tra &amp; đăng ký</li>
              </ol>
            )}
            <div key={preview ? 'preview' : action} className="tab-panel">
              <h2>{text(row, 'fullName')}</h2>
              {action === 'commit' ? (
                <div className="attendance-options" role="radiogroup" aria-label="Cam kết">
                  {commitments.map(([v, label]) => (
                    <label key={v}>
                      <input
                        type="radio"
                        name="commitment"
                        checked={commit === v}
                        value={v}
                        onChange={() => setCommit(v)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              ) : action === 'hold' ? (
                <p>Xác nhận bảo lưu kết quả và quyền lợi học tập của học viên?</p>
              ) : preview ? (
                <>
                  <dl className="summary-values">
                    {[
                      ['Gmail', text(preview, 'email')],
                      ['Khóa', text(preview, 'course')],
                      ['Lớp', text(preview, 'classCode')],
                      ['Cơ sở', text(preview, 'branch')],
                      ['Lịch', text(preview, 'schedule')],
                      ['Giảng viên', text(preview, 'teacher')],
                      ['Sĩ số', text(preview, 'occupancy')],
                      ['Cam kết', translated(text(preview, 'commitment'), commitmentLabels)],
                      ['Học phí', asMoney(preview.feeVnd)],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v || '—'}</dd>
                      </div>
                    ))}
                  </dl>
                  <button type="button" onClick={() => setPreview(null)}>
                    Chọn lại lớp
                  </button>
                </>
              ) : (
                <>
                  <div className="wf-bar staff-filter-panel">
                    {select(
                      'Khóa học',
                      course,
                      (v) => {
                        setCourse(v)
                        setTarget('')
                      },
                      choices(rows(courses.data), 'id', 'name'),
                      'Tất cả',
                    )}
                    {select(
                      'Cơ sở',
                      campus,
                      (v) => {
                        setCampus(v)
                        setTarget('')
                      },
                      choices(rows(branches.data), 'id', 'name'),
                      'Tất cả',
                    )}
                    {select(
                      'Lịch học',
                      shift,
                      (v) => {
                        setShift(v)
                        setTarget('')
                      },
                      choices(rows(slots.data), 'scheduleId', 'label'),
                      'Tất cả',
                    )}
                  </div>
                  {table(
                    [
                      { label: 'Mã lớp', tone: 'emphasis' },
                      'Khóa học',
                      { label: 'Lịch học', tone: 'support' },
                      'Cơ sở',
                      { label: 'Sĩ số', tone: 'support' },
                      'Giảng viên',
                    ],
                    rows(available.data).filter((r) => queue || r.classId !== row.classId).map((r) => {
                      const id = keyOf(r, 'classId')
                      return {
                        key: id,
                        cells: [
                          text(r, 'classCode'),
                          text(r, 'courseName'),
                          text(r, 'scheduleLabel'),
                          text(r, 'branchName'),
                          [text(r, 'enrolledCount'), text(r, 'capacity')].join('/'),
                          text(r, 'teacherName') || 'Chưa phân công',
                        ],
                      }
                    }),
                    'Chưa có lớp phù hợp.',
                    {
                      name: 'placement-class',
                      label: 'Chọn lớp',
                      value: target,
                      onChange: setTarget,
                    },
                  )}
                </>
              )}
              {feedback(save, available, courses, branches, slots)}
            </div>
            {formActions(
              close,
              save.isPending ||
                (action === 'place' && !target) ||
                (action === 'commit' && !commit),
              action === 'place' ? (preview ? 'Đăng ký' : 'Kiểm tra') : 'Xác nhận',
            )}
          </form>,
        )}
    </ThemedSection>
  )
}
