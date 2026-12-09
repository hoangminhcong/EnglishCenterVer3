import { useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import {
  localWorkflow,
  useResource,
  useSave,
  keyOf,
  routeId,
  rows,
  object,
  text,
  asMoney,
  type Row,
} from '@/services/api/workflow'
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
const base = '/staff/academic/',
  commitments = [
    ['VALID', 'Còn'],
    ['LOST', 'Mất'],
  ] as const
export function AcademicStudentsPage() {
  const [tab, setTab] = useState('queue'),
    [q, setQ] = useState(''),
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
  const queue = tab === 'queue',
    branches = useResource('/public/branches'),
    list = useResource(base + (queue ? 'placement-queue' : 'students'), {
      q,
      branchId: branch,
      [queue ? 'commitment' : 'status']: filter,
      page,
      pageSize: 25,
    })
  const courseOptions = useResource(
    '/staff/courses',
    { context: 'CLASS_CREATE' },
    action === 'place',
  )
  const available = useResource(
    base + 'classes',
    { courseId: course, branchId: campus, scheduleId: shift, availableOnly: true },
    action === 'place' && !!row,
  )
  const data = rows(list.data),
    save = useSave()
  function switchTab(next: string) {
    setTab(next)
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
    setCourse(text(r, 'targetCourseId', 'desiredCourseId', 'courseId'))
    setCampus(text(r, 'desiredBranchId', 'branchId'))
    setShift(text(r, 'scheduleId'))
    setPreview(null)
    setToken(crypto.randomUUID())
    save.reset()
  }
  const close = () => {
    setRow(null)
    setAction('')
  }
  const submit = () => {
    if (!row) return
    const queueId = keyOf(row, 'queueId'),
      enrollmentId = text(row, 'enrollmentId')
    if (action === 'commit') {
      save.mutate(
        () =>
          localWorkflow.patch(base + 'placement-queue/' + routeId(queueId) + '/commitment', {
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
          localWorkflow.post(base + 'student-requests/' + routeId(text(row, 'requestId')) + '/status', {
            decision: 'APPROVE_HOLD',
            version: row.version,
          }),
        { onSuccess: close },
      )
      return
    }
    if (!preview) {
      save.mutate(
        () =>
          localWorkflow.post(base + 'placement-preview', {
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
          ? localWorkflow.post(
              base + 'placement-confirm',
              { queueId, targetClassId: target, version: preview.version },
              { 'Idempotency-Key': token },
            )
          : localWorkflow.post(base + 'class-transfers', {
              enrollmentId,
              fromClassId: text(preview, 'fromClassId') || text(row, 'classId', 'fromClassId'),
              toClassId: target,
              version: preview.version,
            }),
      { onSuccess: close },
    )
  }
  return (
    <ThemedSection as="section" theme="teal" className="wf academic-page">
      <PageHeader title="Quản lý học viên" />
      {tabs(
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
          {queue &&
            search(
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
            queue
              ? commitments
              : [
                  ['STUDYING', 'Đang học'],
                  ['ON_HOLD', 'Bảo lưu'],
                  ['STOPPED', 'Ngừng học'],
                ],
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
                { label: 'Khóa học', tone: 'support' },
                { label: 'Trạng thái', tone: 'status' },
                { label: 'Cam kết', tone: 'status' },
                'Hành động',
              ],
          data.map((r) => {
            const hold = text(r, 'type', 'requestType') === 'HOLD'
            return {
              key: keyOf(r, queue ? 'queueId' : 'enrollmentId'),
              cells: [
                text(r, 'fullName'),
                text(r, 'phone'),
                ...(queue
                  ? [
                      text(r, 'desiredCourse', 'targetCourse', 'course'),
                      text(r, 'previousBranch', 'branch'),
                      text(r, 'desiredBranch'),
                      text(r, 'schedule', 'shift'),
                      translated(text(r, 'commitment'), commitments),
                      translated(text(r, 'type', 'status'), [
                        ['HOLD', 'Bảo lưu'],
                        ['CONTINUE', 'Học tiếp'],
                        ['RETAKE', 'Học lại'],
                        ['RETURN', 'Bảo lưu quay lại học'],
                      ]),
                    ]
                  : [
                      text(r, 'course', 'courseName'),
                      translated(text(r, 'academicStatus'), [
                        ['STUDYING', 'Đang học'],
                        ['COMPLETED', 'Hoàn thành'],
                        ['ON_HOLD', 'Bảo lưu'],
                        ['STOPPED', 'Ngừng học'],
                      ]),
                      translated(text(r, 'commitment'), commitments),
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
                        disabled={!r.canReassign}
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
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Trước
          </button>
          Trang {page}
          <button disabled={data.length < 25} onClick={() => setPage(page + 1)}>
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
                      ['Khóa', text(preview, 'course', 'courseName')],
                      ['Lớp', text(preview, 'class', 'classCode')],
                      ['Cơ sở', text(preview, 'branch')],
                      ['Lịch', text(preview, 'schedule')],
                      ['Giảng viên', text(preview, 'teacher')],
                      ['Sĩ số', text(preview, 'occupancy')],
                      ['Cam kết', translated(text(preview, 'commitment'), commitments)],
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
                      choices(rows(courseOptions.data), 'courseId', 'name'),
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
                      [
                        ['246-18', 'Thứ 2–4–6 · 18h'],
                        ['246-20', 'Thứ 2–4–6 · 20h'],
                        ['357-18', 'Thứ 3–5–7 · 18h'],
                        ['357-20', 'Thứ 3–5–7 · 20h'],
                      ],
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
                    rows(available.data).map((r) => {
                      const id = keyOf(r, 'classId')
                      return {
                        key: id,
                        cells: [
                          text(r, 'code', 'classCode'),
                          text(r, 'courseName', 'course'),
                          text(r, 'schedule'),
                          text(r, 'branch'),
                          [text(r, 'occupancy'), text(r, 'capacity')].join('/'),
                          text(r, 'teacher'),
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
              {feedback(save, available, courseOptions)}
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
