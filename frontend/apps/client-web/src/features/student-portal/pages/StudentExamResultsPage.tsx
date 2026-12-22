import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BadgeCheck,
  BookOpenCheck,
  CalendarClock,
  CirclePlay,
  Info,
  RotateCcw,
  X,
} from 'lucide-react'
import { ErrorBlock } from '@/components/ui/StateViews'
import { branchApi } from '@/features/about/api/branchApi'
import { useSendCourseRequestMutation } from '../hooks/useStudentPortal'
import type { CourseRequest } from '../model/studentPortal.types'
import { NoEnrollmentCard } from '../components/NoEnrollmentCard'
import { OceanSpotlightCard } from '../components/OceanSpotlightCard'
import { PortalLoadingBlock } from '../components/PortalLoadingBlock'
import { StudentMetricValue } from '../components/StudentMetricValue'
import { usePortalToast } from '../components/portalToastContext'
import { useCourseView } from '../model/courseView'

const columns = [
  'P1 (6)',
  'P2 (25)',
  'P3 (39)',
  'P4 (30)',
  'LC',
  'P5 (30)',
  'P6 (16)',
  'P7 đơn (29)',
  'P7 đôi, ba (25)',
  'RC',
  'LC',
  'RC',
  'TOTAL',
]
const options = [
  {
    type: 'REPEAT',
    name: 'Học lại',
    heading: 'Đăng ký học lại',
    description: 'Đã hoàn thành khóa, đủ chuyên cần nhưng chưa đạt mục tiêu.',
    tone: 'sky',
    icon: RotateCcw,
  },
  {
    type: 'HOLD',
    name: 'Bảo lưu',
    heading: 'Xác nhận yêu cầu bảo lưu',
    description: 'Tạm dừng học vì lý do chính đáng.',
    tone: 'amber',
    icon: CalendarClock,
  },
  {
    type: 'RETURN',
    name: 'Bảo lưu quay lại học',
    heading: 'Bảo lưu quay lại học',
    description: 'Đã có đơn bảo lưu và muốn xếp lớp học tiếp.',
    tone: 'indigo',
    icon: CirclePlay,
  },
  {
    type: 'CONTINUE',
    name: 'Học tiếp',
    heading: 'Đăng ký học tiếp',
    description: 'Đăng ký lịch học và ca học cho lộ trình tiếp theo.',
    tone: 'emerald',
    icon: BookOpenCheck,
  },
] as const
const shifts = [
  ['18h', 'Ca 18h', '18:00 – 20:00'],
  ['20h', 'Ca 20h', '20:00 – 22:00'],
]
const patterns = [
  ['2-4-6', 'Thứ 2 – 4 – 6'],
  ['3-5-7', 'Thứ 3 – 5 – 7'],
]

export function StudentExamResultsPage() {
  const { view, loading, error, retry, studentName } = useCourseView()
  const [selection, setSelection] = useState<{ option: (typeof options)[number]; enrollmentId: string } | null>(null)
  const unlocked = Boolean(view?.enrollmentId && view.hasFinalGrade)
  const active = unlocked && selection && selection.enrollmentId === view?.enrollmentId ? selection.option : null
  const [allowMode, setAllowMode] = useState(true),
    [failure, setFailure] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const submitRequest = useSendCourseRequestMutation()
  const busy = submitRequest.isPending
  const { showToast } = usePortalToast()
  const branches = useQuery({
    queryKey: ['course-request', 'branches'],
    queryFn: () => branchApi.getPublicBranches({ scope: 'schedule' }),
    enabled: Boolean(active && active.type !== 'HOLD'),
  })
  useEffect(() => {
    if (active) dialog.current?.showModal()
  }, [active])
  const sites = branches.data ?? []
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!active || !view?.hasFinalGrade || busy) return
    const form = new FormData(e.currentTarget)
    setFailure('')
    try {
      if (!view.enrollmentId) throw new Error('Chưa tìm thấy lượt ghi danh cho lớp này.')
      const request: CourseRequest = { type: active.type, enrollmentId: view.enrollmentId }
      if (active.type !== 'HOLD') {
        request.branchId = String(form.get('branch') ?? '')
        request.dayPattern = String(form.get('days'))
        request.shift = String(form.get('shift'))
        if (!request.branchId) throw new Error('Hãy chọn cơ sở nguyện vọng.')
        if (active.type === 'RETURN' && allowMode) request.resumeMode = String(form.get('mode'))
      }
      await submitRequest.mutateAsync(request)
      dialog.current?.close()
      showToast('Đã gửi yêu cầu học vụ tới Giáo vụ.')
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'Chưa gửi được yêu cầu.')
    }
  }
  if (loading) return <PortalLoadingBlock label="Đang tải bảng điểm..." />
  if (error) return <ErrorBlock message="Chưa tải được bảng điểm." onRetry={() => void retry()} />
  if (!view) return <NoEnrollmentCard studentName={studentName} />
  return (
    <div className="sc-stack">
      {view.grades.map((g) => (
        <OceanSpotlightCard
          as="section"
          key={g.name}
          className="sc-grade"
          tone={g.values ? 'sky' : 'indigo'}
          beam={Boolean(g.values)}
        >
          <header>
            <h2>{g.name}</h2>
            <span className={'sc-badge ' + (g.values ? 'good' : '')}>
              {g.values && <BadgeCheck size={15} />} {g.values ? 'Đã công bố' : 'Chưa công bố'}
            </span>
          </header>
          {g.values ? (
            <div className="sc-scroll" role="region" aria-label={'Điểm ' + g.name} tabIndex={0}>
              <table className="sc-table sc-grade-table">
                <thead>
                  <tr>
                    {columns.map((label, i) => (
                      <th scope="col" key={i}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {g.values.map((v, i) => (
                      <td key={i}>
                        {i === columns.length - 1 && v !== null
                          ? <StudentMetricValue key={v} value={String(v)} />
                          : v ?? '—'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sc-empty sc-grade-empty">Chưa có điểm được công bố.</p>
          )}
        </OceanSpotlightCard>
      ))}
      {!unlocked && (
        <p className="sc-note sc-request-note" id="request-lock" role="status">
          <Info size={18} aria-hidden="true" />
          Bạn có thể gửi nguyện vọng sau khi giảng viên nhập điểm Final Test của lớp này.
        </p>
      )}
      <section className="sc-services" aria-label="Yêu cầu học vụ">
        {options.map((o) => (
          <OceanSpotlightCard className="sc-service" tone={o.tone} key={o.type}>
            <span className="sc-metric-icon" aria-hidden="true">
              <o.icon size={18} />
            </span>
            <h3>{o.name}</h3>
            <p>{o.description}</p>
            <button
              className="sc-button"
              disabled={!unlocked}
              aria-describedby={unlocked ? undefined : 'request-lock'}
              onClick={() => {
                if (!view.enrollmentId || !unlocked) return
                setFailure('')
                setAllowMode(true)
                setSelection({ option: o, enrollmentId: view.enrollmentId })
              }}
              aria-label={'Gửi yêu cầu ' + o.name.toLowerCase()}
            >
              Gửi yêu cầu <ArrowRight size={14} />
            </button>
          </OceanSpotlightCard>
        ))}
      </section>
      {active && (
        <dialog
          ref={dialog}
          className="sc-dialog"
          aria-labelledby="request-title"
          onClose={() => setSelection(null)}
          onCancel={(e) => {
            if (busy) e.preventDefault()
          }}
        >
          <form onSubmit={send}>
            <header>
              <h2 id="request-title">{active.heading}</h2>
              <button
                className="sc-icon"
                type="button"
                aria-label="Đóng"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                <X size={18} />
              </button>
            </header>
            <div className="sc-form">
              <div className="sc-person">
                <span>{active.type === 'RETURN' ? 'Hồ sơ bảo lưu' : 'Thông tin học viên'}</span>
                <strong>{view.studentName}</strong>
              </div>
              {active.type === 'HOLD' ? (
                <p className="sc-note">
                  <Info size={19} />
                  Yêu cầu bảo lưu sẽ tạm dừng lộ trình học hiện tại và giữ lại số buổi còn lại cho
                  đến khi bạn đăng ký quay lại học.
                </p>
              ) : (
                <>
                  {active.type === 'RETURN' && (
                    <label className="sc-choice">
                      <input
                        type="checkbox"
                        checked={allowMode}
                        onChange={(e) => setAllowMode(e.target.checked)}
                      />
                      Có lựa chọn Học lại / Học tiếp
                    </label>
                  )}
                  <label>
                    Cơ sở nguyện vọng
                    <select name="branch" required>
                      {sites.map((s) => (
                        <option value={s.id} key={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {branches.isError && (
                    <button
                      className="sc-button"
                      type="button"
                      onClick={() => void branches.refetch()}
                    >
                      Tải lại danh sách cơ sở
                    </button>
                  )}
                  {active.type === 'RETURN' && (
                    <label>
                      Hình thức học
                      <select name="mode" disabled={!allowMode}>
                        <option value="CONTINUE">Học tiếp</option>
                        <option value="REPEAT">Học lại</option>
                      </select>
                      <small>
                        {allowMode
                          ? 'Đủ điều kiện chọn Học tiếp hoặc Học lại'
                          : 'Không áp dụng lựa chọn Học lại / Học tiếp'}
                      </small>
                    </label>
                  )}
                  <fieldset>
                    <legend>Ca học nguyện vọng</legend>
                    <div>
                      {shifts.map(([v, l, t], i) => (
                        <label className="sc-choice" key={v}>
                          <input type="radio" name="shift" value={v} defaultChecked={!i} />
                          <span>
                            {l}
                            <small>{t}</small>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend>Lịch học nguyện vọng</legend>
                    <div>
                      {patterns.map(([v, l], i) => (
                        <label className="sc-choice" key={v}>
                          <input type="radio" name="days" value={v} defaultChecked={!i} />
                          {l}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
              {failure && <p role="alert">{failure}</p>}
            </div>
            <footer>
              <button
                type="button"
                className="sc-button"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                Hủy
              </button>
              <button
                className="sc-button primary"
                disabled={busy || (active.type !== 'HOLD' && !sites.length)}
              >
                {busy
                  ? 'Đang gửi…'
                  : 'Gửi yêu cầu ' +
                    (active.type === 'RETURN' ? 'quay lại học' : active.name.toLowerCase())}
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </div>
  )
}
