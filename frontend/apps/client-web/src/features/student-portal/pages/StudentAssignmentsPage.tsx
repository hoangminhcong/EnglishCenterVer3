import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ExternalLink, Pencil, Search, X } from 'lucide-react'
import { toSafeHttpUrl } from '@english-center/utils'
import { ErrorBlock } from '@/components/ui/StateViews'
import { NoEnrollmentCard } from '../components/NoEnrollmentCard'
import { OceanSpotlightCard } from '../components/OceanSpotlightCard'
import { PortalLoadingBlock } from '../components/PortalLoadingBlock'
import { usePortalToast } from '../components/portalToastContext'
import { useCourseView, type CourseAssignment } from '../model/courseView'
import { ASSIGNMENT_STATUS_LABELS } from '../model/studentPortal.types'
import { useSubmitHomeworkMutation, useSubmitDemoScoreMutation } from '../hooks/useStudentPortal'
import {
  validateHomeworkSubmission,
  validateDemoScoreSubmission,
} from '../model/studentPortal.schema'

const filters = [
  ['all', 'Tất cả', 'slate'],
  ['missing', 'Thiếu', 'amber'],
  ['done', 'Đã hoàn thiện', 'teal'],
  ['submitted', 'Chờ kiểm tra', 'sky'],
  ['passed', 'Đã đạt', 'emerald'],
  ['failed', 'Chưa đạt', 'rose'],
] as const
const homeworkCounts = [
  ['Tổng số bài', 'slate'],
  ['Đã nộp', 'sky'],
  ['Đã đạt', 'emerald'],
  ['Chưa đạt', 'rose'],
  ['Còn thiếu', 'amber'],
] as const
const attendanceCounts = [
  ['Tổng số buổi', 'slate'],
  ['Có mặt', 'emerald'],
  ['Nghỉ', 'rose'],
  ['Đi muộn', 'amber'],
] as const
const attendanceColumns = ['Buổi', 'Ngày học', 'Nội dung', 'Trạng thái', 'Ghi chú']
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()

export function StudentAssignmentsPage() {
  const { demo, view, loading, error, retry, studentName, saveDemo } = useCourseView()
  const [params, setParams] = useSearchParams()
  const attendance = params.get('tab') === 'attendance'
  const [filter, setFilter] = useState('all'),
    [query, setQuery] = useState('')
  const [item, setItem] = useState<CourseAssignment | null>(null),
    [failure, setFailure] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const submit = useSubmitHomeworkMutation(),
    score = useSubmitDemoScoreMutation()
  const busy = submit.isPending || score.isPending
  const { showToast } = usePortalToast()
  useEffect(() => {
    if (item) dialog.current?.showModal()
  }, [item])
  const opened = params.get('open')
  const ready = Boolean(view)
  useEffect(() => {
    if (opened && ready && !attendance)
      document.getElementById('work-' + opened)?.scrollIntoView({ block: 'start' })
  }, [opened, ready, attendance])
  function edit(a: CourseAssignment) {
    setFailure('')
    setItem(a)
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!item || busy) return
    const form = new FormData(e.currentTarget)
    const link = String(form.get('link') ?? '').trim()
    const original = item.original
    try {
      setFailure('')
      if (demo) {
        if (!/^https?:\/\//i.test(link) || !toSafeHttpUrl(link))
          throw new Error('Nhập liên kết bắt đầu bằng https:// hoặc http://.')
        saveDemo((s) => {
          s.links[item.code] = link
        })
      } else if (original?.isDemoTest) {
        const entry = {
          assignmentId: item.id,
          lcScore: Number(form.get('lc')),
          rcScore: Number(form.get('rc')),
        }
        const invalid = validateDemoScoreSubmission(entry)
        if (invalid) throw new Error(invalid)
        await score.mutateAsync(entry)
      } else if (original) {
        const entry = {
          assignmentId: item.id,
          driveLink: link,
          studentAnswerNote: String(form.get('note') ?? ''),
          lcCorrect: Number(form.get('lc') ?? original.submission.partScores?.lc ?? 0),
          rcCorrect: Number(form.get('rc') ?? original.submission.partScores?.rc ?? 0),
        }
        const invalid = validateHomeworkSubmission(original, entry)
        if (invalid) throw new Error(invalid)
        await submit.mutateAsync(entry)
      }
      dialog.current?.close()
      showToast('Đã lưu bài nộp.')
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'Chưa lưu được bài nộp.')
    }
  }
  if (loading) return <PortalLoadingBlock label="Đang tải bài tập..." />
  if (error)
    return <ErrorBlock message="Chưa tải được bài tập và điểm danh." onRetry={() => void retry()} />
  if (!view) return <NoEnrollmentCard studentName={studentName} />
  const rows = view.assignments.filter(
    (a) =>
      (filter === 'all' ||
        (filter === 'done'
          ? a.status !== 'todo'
          : filter === 'missing'
            ? a.missing
            : a.status === filter)) &&
      fold(a.code + ' ' + a.title).includes(fold(query.trim())),
  )
  const original = item?.original
  const exam = original?.isDemoTest
  const countLabels = attendance ? attendanceCounts : homeworkCounts
  const totals = attendance ? view.attendanceTotals : view.totals
  return (
    <div className="sc-stack">
      <div className="sc-switch" role="group" data-attendance={attendance} aria-label="Bài tập và điểm danh">
        {['Nộp BTVN & điền điểm', 'Lịch sử điểm danh'].map((label, i) => (
          <button
            key={label}
            aria-pressed={attendance === Boolean(i)}
            onClick={() => setParams(i ? { tab: 'attendance' } : {})}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="sc-stack sc-enter" key={attendance ? 'attendance' : 'work'}>
        <div className={attendance ? 'sc-counts four' : 'sc-counts'}>
          {countLabels.map(([label, tone], i) => (
            <OceanSpotlightCard as="div" className="sc-count" tone={tone} key={label}>
              <span>{label}</span>
              <b>{totals[i]}</b>
            </OceanSpotlightCard>
          ))}
        </div>
        {attendance ? (
          <section className="sc-card sc-scroll" tabIndex={0} aria-label="Lịch sử điểm danh">
            <table className="sc-table sc-attendance">
              <thead>
                <tr>
                  {attendanceColumns.map((c) => (
                    <th scope="col" key={c}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.attendance.map(([n, date, content, status, note]) => (
                  <tr key={n + '-' + date}>
                    <th scope="row">{n}</th>
                    <td>{date}</td>
                    <td>{content || '—'}</td>
                    <td>
                      <span
                        className={
                          'sc-badge ' +
                          (status === 'Đúng giờ' ? 'good' : status === 'Muộn' ? 'warm' : '')
                        }
                      >
                        {status}
                      </span>
                    </td>
                    <td>{note}</td>
                  </tr>
                ))}
                {!view.attendance.length && (
                  <tr>
                    <td colSpan={5}>Chưa có lịch sử điểm danh.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        ) : (
          <>
            <div className="sc-filters">
              <div className="sc-chips" role="group" aria-label="Lọc bài tập">
                {filters.map(([key, label, tone]) => (
                  <button
                    key={key}
                    data-tone={tone}
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="sc-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Tìm theo tên hoặc mã bài"
                  placeholder="Tìm theo tên hoặc mã bài"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </div>
            <div className="sc-stack sc-enter" key={filter}>
              {rows.map((a) => {
                const url = toSafeHttpUrl(a.driveLink),
                  attachment = toSafeHttpUrl(a.original?.attachmentUrl)
                const locked =
                  a.original?.submission.isConfirmedByTeacher ||
                  a.original?.isClosed ||
                  a.status === 'passed'
                return (
                  <article
                    className="sc-card sc-work"
                    data-status={a.status}
                    id={'work-' + a.id}
                    key={a.id}
                  >
                    <header>
                      <div>
                        <span className="sc-code">{a.code}</span>
                        {a.title && <h2>{a.title}</h2>}
                      </div>
                      <span
                        className={
                          'sc-badge ' +
                          (a.status === 'todo' ? 'warm' : a.status === 'passed' ? 'good' : '')
                        }
                      >
                        {a.missing
                          ? 'Thiếu'
                          : (ASSIGNMENT_STATUS_LABELS[
                              a.status as keyof typeof ASSIGNMENT_STATUS_LABELS
                            ] ?? a.status)}
                      </span>
                    </header>
                    {!!a.paragraphs?.length && (
                      <div className="sc-sheet">
                        {a.paragraphs.map((p, i) => {
                          const Heading = p.kind === 'heading' ? 'h3' : 'p'
                          return (
                            <Heading key={i} className={'sc-' + p.kind}>
                              {p.runs.map((run, j) =>
                                run.style === 'bold' ? (
                                  <strong key={j}>{run.text}</strong>
                                ) : (
                                  <span
                                    className={
                                      run.style === 'resource' ? 'sc-resource-name' : undefined
                                    }
                                    key={j}
                                  >
                                    {run.text}
                                  </span>
                                ),
                              )}
                            </Heading>
                          )
                        })}
                      </div>
                    )}
                    {a.instructions && (
                      <div className="sc-sheet">
                        {a.instructions
                          .split(/\r?\n/)
                          .filter(Boolean)
                          .map((p, i) =>
                            /^I{1,2}\. (?:LC|RC)/.test(p) ? (
                              <h3 key={i}>{p}</h3>
                            ) : (
                              <p
                                key={i}
                                className={
                                  /^[+-]/.test(p) ? 'sc-step' : /^\d+\./.test(p) ? 'sc-task' : ''
                                }
                              >
                                {p}
                              </p>
                            ),
                          )}
                      </div>
                    )}
                    {attachment && (
                      <a className="sc-resource" href={attachment} target="_blank" rel="noreferrer">
                        Tài liệu bài tập <ExternalLink size={14} />
                      </a>
                    )}
                    {a.original?.submission.teacherFeedback && (
                      <p>Nhận xét: {a.original.submission.teacherFeedback}</p>
                    )}
                    <footer>
                      {url && (
                        <a className="sc-resource" href={url} target="_blank" rel="noreferrer">
                          Link đã nộp: {url.replace(/^https?:\/\//, '')} <ExternalLink size={14} />
                        </a>
                      )}
                      {!locked && (
                        <button
                          className={a.status === 'todo' ? 'sc-button primary' : 'sc-button'}
                          onClick={() => edit(a)}
                        >
                          {a.status === 'todo' ? (
                            'Nộp bài'
                          ) : (
                            <>
                              <Pencil size={14} /> Sửa
                            </>
                          )}
                        </button>
                      )}
                    </footer>
                  </article>
                )
              })}
              {!rows.length && (
                <div className="sc-card sc-empty">
                  {demo && filter === 'passed' && !query
                    ? 'Bản mẫu có 2 bài đã đạt. Nội dung chi tiết trong mẫu chỉ có BTVN03 và BTVN04.'
                    : 'Không có bài tập phù hợp.'}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {item && (
        <dialog
          className="sc-dialog"
          ref={dialog}
          aria-labelledby="work-dialog-title"
          onCancel={(e) => {
            if (busy) e.preventDefault()
          }}
          onClose={() => setItem(null)}
        >
          <form onSubmit={save}>
            <header>
              <h2 id="work-dialog-title">
                {item.status === 'todo' ? 'Nộp bài tập về nhà' : 'Sửa link nộp bài'}
              </h2>
              <button
                type="button"
                className="sc-icon"
                aria-label="Đóng"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                <X size={18} />
              </button>
            </header>
            <div className="sc-form">
              {!exam && (
                <label>
                  Link nộp bài
                  <input
                    name="link"
                    type="url"
                    required={
                      demo ||
                      !original?.submissionFormat ||
                      ['drive_link', 'file_url'].includes(original.submissionFormat)
                    }
                    defaultValue={item.driveLink}
                    placeholder="https://…"
                    autoFocus
                  />
                </label>
              )}
              {original?.submissionFormat === 'note' && (
                <label>
                  Nội dung bài nộp
                  <textarea
                    name="note"
                    required
                    defaultValue={original.submission.studentAnswerNote}
                  />
                </label>
              )}
              {(['lc', 'rc'] as const).map((k) => {
                const part = original?.parts?.find((p) => p.key === k)
                return (
                  (exam || part) && (
                    <label key={k}>
                      {k.toUpperCase()}
                      <input
                        name={k}
                        type="number"
                        min={0}
                        max={exam ? 495 : part?.maxQuestions}
                        required
                        defaultValue={
                          (exam
                            ? original?.submission.demoScores
                            : original?.submission.partScores)?.[k]
                        }
                      />
                    </label>
                  )
                )
              })}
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
              <button className="sc-button primary" disabled={busy}>
                {busy ? 'Đang lưu…' : item.status === 'todo' ? 'Nộp bài' : 'Lưu thay đổi'}
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </div>
  )
}
