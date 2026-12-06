import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useRef, useState } from 'react'
import { localWorkflow, useResource, useSave, keyOf, routeId, rows, text } from '@/services/api/workflow'
import {
  feedback,
  table,
  search,
  select,
  field,
  dialog,
  formActions,
  values,
} from '@/shared/workflow'
import { teacherPath, useClassPicker, safeLink } from '../api/teacherWorkflow'
const levels = [
  ['PASS', 'Đạt'],
  ['FAIL', 'Chưa đạt'],
  ['COMPLETED', 'Đã hoàn thiện'],
  ['MISSING', 'Thiếu'],
]
function cleanContent(node: Node): string {
  const plain = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  if (node.nodeType === Node.TEXT_NODE) return plain(node.textContent ?? '')
  if (!(node instanceof HTMLElement)) return ''
  const body = Array.from(node.childNodes, cleanContent).join(''),
    tag = node.tagName.toLowerCase()
  if (tag === 'a') {
    const href = safeLink(node.getAttribute('href') ?? '')
    return href ? '<a href="' + plain(href) + '">' + body + '</a>' : body
  }
  if (tag === 'br') return '<br>'
  return ['p', 'div', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li'].includes(tag)
    ? '<' + tag + '>' + body + '</' + tag + '>'
    : body
}
export function TeacherAssignmentsPage() {
  const { can } = useStaffAuth()
  const picker = useClassPicker(),
    [chosen, setAssignment] = useState(''),
    [open, setOpen] = useState(false),
    [message, setMessage] = useState('')
  const editor = useRef<HTMLDivElement>(null),
    [linkLabel, setLinkLabel] = useState(''),
    [url, setUrl] = useState(''),
    [linkOpen, setLinkOpen] = useState(false),
    selection = useRef<Range | null>(null)
  const catalog = useResource(
    teacherPath + 'assignments',
    { classId: picker.classId },
    !!picker.classId,
  )
  const list = rows(catalog.data, 'assignments').sort(
    (a, b) => Number(b.assignmentNumber) - Number(a.assignmentNumber),
  )
  const assignment = list.some((row) => keyOf(row, 'assignmentId') === chosen)
    ? chosen
    : keyOf(list[0] ?? {}, 'assignmentId')
  const data = useResource(
      teacherPath + 'assignments',
      { classId: picker.classId, assignmentId: assignment },
      !!picker.classId && !!assignment,
    ),
    save = useSave(),
    roster = rows(data.data, 'roster')
  function addLink() {
    const href = safeLink(url)
    if (!href || !linkLabel.trim()) {
      setMessage('Nhập cụm từ và liên kết HTTP(S).')
      return
    }
    const anchor = document.createElement('a')
    anchor.href = href
    anchor.textContent = linkLabel
    const range = selection.current
    if (range && editor.current?.contains(range.commonAncestorContainer)) {
      range.deleteContents()
      range.insertNode(anchor)
    } else editor.current?.append(anchor)
    setLinkOpen(false)
    setMessage('')
    editor.current?.focus()
  }
  return (
    <section className="wf">
      <h1>Bài tập về nhà</h1>
      <div className="wf-bar">
        {search('Tìm lớp theo mã', picker.query, picker.setQuery)}
        {select(
          'Lớp',
          picker.classId,
          (v) => {
            picker.setClass(v)
            setAssignment('')
          },
          picker.options,
        )}
        {select(
          'Bài tập',
          assignment,
          setAssignment,
          list.map((r) => [keyOf(r, 'assignmentId'), 'BTVN ' + text(r, 'assignmentNumber')]),
          'Chọn BTVN',
          !picker.classId,
        )}
        {picker.classId && can('assignments.create') && (
          <button
            className="primary"
            onClick={() => {
              setOpen(true)
              setMessage('')
              setLinkOpen(false)
              save.reset()
            }}
          >
            Thêm bài tập
          </button>
        )}
      </div>
      {feedback(picker.classes, catalog, data, save)}
      {table(
        ['Họ và tên', 'Liên kết bài nộp', 'Trạng thái', 'Nhận xét'],
        roster.map((r) => {
          const id = keyOf(r, 'enrollmentId'),
            href = safeLink(text(r, 'submissionUrl')),
            form = 'review-' + id
          return {
            key: id + text(r, 'version'),
            cells: [
              text(r, 'fullName'),
              href ? (
                <a href={href} target="_blank" rel="noreferrer">
                  Xem bài nộp
                </a>
              ) : (
                'Chưa có link nộp'
              ),
              <select key="status"
                aria-label="Trạng thái BTVN"
                form={form}
                name="gradeStatus"
                required
                defaultValue={text(r, 'gradeStatus')}
              >
                <option value="">Chọn</option>
                {levels.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>,
              <div key="comment" className="comment-cell">
                <input
                  form={form}
                  name="comment"
                  aria-label="Nhận xét"
                  defaultValue={text(r, 'comment')}
                />
                <form
                  id={form}
                  onSubmit={(e) => {
                    const f = values(e)
                    save.mutate(() =>
                      localWorkflow.put(
                        teacherPath +
                          'assignments/' +
                          routeId(assignment) +
                          '/grades/' +
                          routeId(id),
                        { ...f, version: r.version },
                      ),
                    )
                  }}
                >
                  <button disabled={!can('assignments.grade') || save.isPending}>Lưu</button>
                </form>
              </div>,
            ],
          }
        }),
        assignment ? 'Chưa có học viên trong lớp.' : 'Lớp chưa có bài tập về nhà.',
      )}
      {open &&
        dialog(
          'Thêm bài tập về nhà',
          () => setOpen(false),
          <form
            onSubmit={(e) => {
              const f = values(e),
                root = editor.current
              if (!root?.innerText.trim()) {
                setMessage('Nhập nội dung bài tập.')
                return
              }
              const richContent = Array.from(root.childNodes, cleanContent).join('')
              save.mutate(
                () =>
                  localWorkflow.post(teacherPath + 'assignments', {
                    classId: picker.classId,
                    assignmentNumber: Number(f.ordinal),
                    richContent,
                  }),
                {
                  onSuccess: (result) => {
                    setOpen(false)
                    setAssignment(keyOf(result as Record<string, unknown>, 'assignmentId'))
                  },
                },
              )
            }}
          >
            {field('Số thứ tự BTVN', 'ordinal', '', 'number', true, { min: 1 })}
            <h2>Nội dung</h2>
            <div className="wf-buttons">
              {[
                ['bold', 'Đậm'],
                ['italic', 'Nghiêng'],
                ['underline', 'Gạch chân'],
                ['insertUnorderedList', 'Danh sách'],
              ].map(([cmd, label]) => (
                <button
                  type="button"
                  key={cmd}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.current?.focus()
                    document.execCommand(cmd)
                  }}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const sel = window.getSelection()
                  selection.current = sel?.rangeCount ? sel.getRangeAt(0).cloneRange() : null
                  setLinkLabel(sel?.toString() ?? '')
                  setUrl('')
                  setLinkOpen(true)
                }}
              >
                Chèn liên kết
              </button>
            </div>
            <div
              className="assignment-editor"
              ref={editor}
              role="textbox"
              aria-label="Nội dung bài tập"
              aria-multiline="true"
              contentEditable
              suppressContentEditableWarning
              onPaste={(e) => {
                e.preventDefault()
                const html = e.clipboardData.getData('text/html')
                if (html) {
                  const parsed = new DOMParser().parseFromString(html, 'text/html')
                  parsed
                    .querySelectorAll('script,style,iframe,object,svg,img')
                    .forEach((el) => el.remove())
                  document.execCommand(
                    'insertHTML',
                    false,
                    Array.from(parsed.body.childNodes, cleanContent).join(''),
                  )
                } else
                  document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
              }}
            />
            {linkOpen && (
              <div className="wf-bar">
                <label>
                  Cụm từ hiển thị
                  <input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} />
                </label>
                <label>
                  Liên kết
                  <input value={url} onChange={(e) => setUrl(e.target.value)} />
                </label>
                <button type="button" onClick={addLink}>
                  Chèn
                </button>
              </div>
            )}
            {message && <p role="alert">{message}</p>}
            {feedback(save)}
            {formActions(() => setOpen(false), save.isPending, 'Giao bài')}
          </form>,
        )}
    </section>
  )
}
