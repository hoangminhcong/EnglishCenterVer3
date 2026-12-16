import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown, ExternalLink, Pencil, Search, X } from 'lucide-react'
import { toSafeHttpUrl } from '@english-center/utils'
import { ErrorBlock } from '@/components/ui/StateViews'
import { NoEnrollmentCard } from '../components/NoEnrollmentCard'
import { OceanSpotlightCard } from '../components/OceanSpotlightCard'
import { PortalLoadingBlock } from '../components/PortalLoadingBlock'
import { StudentMetricValue } from '../components/StudentMetricValue'
import { usePortalToast } from '../components/portalToastContext'
import { useCourseView, type CourseAssignment } from '../model/courseView'
import { ASSIGNMENT_STATUS_LABELS } from '../model/studentPortal.types'
import { useSubmitHomeworkMutation, useSubmitDemoScoreMutation } from '../hooks/useStudentPortal'
import {
  validateHomeworkSubmission,
  validateDemoScoreSubmission,
} from '../model/studentPortal.schema'
import { isRichHomeworkHtml, sanitizeStudentHomeworkHtml } from '../utils/homeworkHtml'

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
const homeworkTones = { todo: 'amber', submitted: 'sky', passed: 'emerald', failed: 'rose' } as const
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()

export function StudentAssignmentsPage() {
  const { view, loading, error, retry, studentName } = useCourseView()
  const [params, setParams] = useSearchParams()
  const attendance = params.get('tab') === 'attendance'
  const [filter, setFilter] = useState('all'),
    [query, setQuery] = useState('')
  const [expandedCards, setExpandedCards] = useState(() => new Map<string, boolean>())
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
      if (original?.isDemoTest) {
        const entry = {
          assignmentId: item.id,
          lcScore: Number(form.get('lc')),
          rcScore: Number(form.get('rc')),
          version: original.submission.version,
        }
        const invalid = validateDemoScoreSubmission(entry)
        if (invalid) throw new Error(invalid)
        await score.mutateAsync(entry)
      } else if (original) {
        const entry = {
          assignmentId: item.id,
          driveLink: link,
          studentAnswerNote: String(form.get('note') ?? ''),
          lcCorrect: form.has('lc') ? Number(form.get('lc')) : null,
          rcCorrect: form.has('rc') ? Number(form.get('rc')) : null,
          version: original.submission.version,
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
  const rows = view.assignments
    .filter(
      (a) =>
        (filter === 'all' ||
          (filter === 'done'
            ? a.status !== 'todo'
            : filter === 'missing'
              ? a.missing
              : a.status === filter)) &&
        fold(a.code + ' ' + a.title).includes(fold(query.trim())),
    )
    .map((assignment) => {
      const attachment = toSafeHttpUrl(assignment.original?.attachmentUrl)
      const feedback = assignment.original?.submission.teacherFeedback?.trim()
      const hasDetails = Boolean(
        assignment.paragraphs?.length || assignment.instructions.trim() || attachment || feedback,
      )
      return { assignment, attachment, feedback, hasDetails }
    })
  const defaultExpandedId = opened ?? view.assignments.find((a) => a.status === 'todo')?.id
  const isExpanded = (id: string) => expandedCards.get(id) ?? (id === defaultExpandedId)
  const expandableIds = rows.filter((row) => row.hasDetails).map(({ assignment }) => assignment.id)
  const allExpanded = expandableIds.every(isExpanded)
  function setExpanded(ids: string[], expanded: boolean) {
    setExpandedCards((current) => {
      const next = new Map(current)
      ids.forEach((id) => next.set(id, expanded))
      return next
    })
  }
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
              <StudentMetricValue key={totals[i]} value={String(totals[i])} />
            </OceanSpotlightCard>
          ))}
        </div>
        {attendance ? (
          <OceanSpotlightCard as="section" className="sc-attendance-panel" tone="teal">
            <div className="sc-scroll" role="region" tabIndex={0} aria-label="Lịch sử điểm danh">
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
            </div>
          </OceanSpotlightCard>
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
              <div className="sc-work-tools">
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
                {expandableIds.length > 0 && (
                  <button
                    type="button"
                    className="sc-button sc-work-all"
                    onClick={() => setExpanded(expandableIds, !allExpanded)}
                  >
                    {allExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
                  </button>
                )}
              </div>
            </div>
            <div className="sc-stack sc-enter" key={filter}>
              {rows.map(({ assignment: a, attachment, feedback, hasDetails }) => {
                const url = toSafeHttpUrl(a.driveLink)
                const locked =
                  a.original?.submission.isConfirmedByTeacher ||
                  a.original?.isClosed ||
                  a.status === 'passed'
                const expanded = hasDetails && isExpanded(a.id)
                const detailsId = 'work-details-' + a.id
                const summary = (
                  <span className="sc-work-summary">
                    <span className="sc-code">{a.code}</span>
                    {a.title && a.title !== a.code && <span className="sc-work-title">{a.title}</span>}
                    <span className="sc-badge">
                      {a.missing
                        ? 'Thiếu'
                        : (ASSIGNMENT_STATUS_LABELS[
                            a.status as keyof typeof ASSIGNMENT_STATUS_LABELS
                          ] ?? a.status)}
                    </span>
                  </span>
                )
                return (
                  <OceanSpotlightCard
                    className="sc-work"
                    tone={a.missing ? 'amber' : homeworkTones[a.status as keyof typeof homeworkTones]}
                    data-status={a.status}
                    id={'work-' + a.id}
                    key={a.id}
                  >
                    <header>
                      <h2>
                        {hasDetails ? (
                          <button
                            type="button"
                            className="sc-work-toggle"
                            aria-expanded={expanded}
                            aria-controls={detailsId}
                            onClick={() => setExpanded([a.id], !expanded)}
                          >
                            {summary}
                            <span className="sc-work-chevron">
                              <ChevronDown size={17} aria-hidden="true" />
                            </span>
                          </button>
                        ) : summary}
                      </h2>
                      {(url || !locked) && (
                        <div className="sc-work-actions">
                          {url && (
                            <a
                              className="sc-button"
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              title={url}
                            >
                              Xem bài nộp <ExternalLink size={14} aria-hidden="true" />
                            </a>
                          )}
                          {!locked && (
                            <button
                              type="button"
                              className={a.status === 'todo' ? 'sc-button primary' : 'sc-button'}
                              onClick={() => edit(a)}
                            >
                              {a.status === 'todo' ? (
                                'Nộp bài'
                              ) : (
                                <><Pencil size={14} aria-hidden="true" /> Sửa</>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </header>
                    {hasDetails && (
                      <div
                        className="sc-work-panel"
                        id={detailsId}
                        data-expanded={expanded}
                        inert={!expanded}
                      >
                        <div className="sc-work-clip">
                          <div className="sc-work-info">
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
                              isRichHomeworkHtml(a.instructions) ? (
                                <div
                                  className="sc-sheet sc-sheet-rich"
                                  dangerouslySetInnerHTML={{
                                    __html: sanitizeStudentHomeworkHtml(a.instructions),
                                  }}
                                />
                              ) : (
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
                              )
                            )}
                            {attachment && (
                              <a className="sc-resource" href={attachment} target="_blank" rel="noreferrer">
                                Tài liệu bài tập <ExternalLink size={14} />
                              </a>
                            )}
                            {feedback && <p>Nhận xét: {feedback}</p>}
                          </div>
                        </div>
                      </div>
                    )}
                  </OceanSpotlightCard>
                )
              })}
              {!rows.length && (
                <div className="sc-card sc-empty">
                  Không có bài tập phù hợp.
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
