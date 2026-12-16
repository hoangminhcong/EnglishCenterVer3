import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Pencil, Plus, Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import {
  localWorkflow,
  useResource,
  useSave,
  keyOf,
  routeId,
  rows,
  text,
  type Row,
} from '@/services/api/workflow'
import {
  tabs,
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
import {
  cleanHomeworkRoot,
  insertHtmlAtEditorSelection,
  normalizeSafeHref,
  plainTextToHomeworkHtml,
  safeColor,
  sanitizeHomeworkHtml,
} from '../api/homeworkHtml'
import './TeacherPortal.css'

const levels = [
  ['PASS', 'Đạt'],
  ['FAIL', 'Chưa đạt'],
  ['COMPLETED', 'Đã hoàn thiện'],
  ['MISSING', 'Thiếu'],
]

const colorPresets = [
  ['#1e293b', 'Màu chữ mặc định'],
  ['#cc0000', 'Đỏ'],
  ['#1d6fa5', 'Xanh dương'],
  ['#15803d', 'Xanh lá'],
  ['#c2410c', 'Cam'],
  ['#7e22ce', 'Tím'],
] as const

function formatHomeworkCode(ordinal: string | number): string {
  const num = Number(ordinal)
  if (!Number.isFinite(num) || num <= 0) return 'BTVN'
  return 'BTVN' + String(num).padStart(2, '0')
}

export function TeacherAssignmentsPage() {
  const { can } = useStaffAuth()
  const picker = useClassPicker()
  const [subTab, setSubTab] = useState<'students' | 'assign'>('students')
  const [chosen, setAssignment] = useState('')
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null)
  const [editingRow, setEditingRow] = useState<Row | null>(null)
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({})
  const [message, setMessage] = useState('')

  const editor = useRef<HTMLDivElement>(null),
    [linkLabel, setLinkLabel] = useState(''),
    [url, setUrl] = useState(''),
    [linkOpen, setLinkOpen] = useState(false),
    [customColor, setCustomColor] = useState('#cc0000'),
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
      subTab === 'students' && !!picker.classId && !!assignment,
    ),
    save = useSave(),
    roster = rows(data.data, 'roster')

  useEffect(() => {
    if (!modalMode || !editor.current) return
    editor.current.innerHTML =
      modalMode === 'edit' && editingRow
        ? sanitizeHomeworkHtml(text(editingRow, 'richContent'))
        : ''
  }, [modalMode, editingRow])

  function openCreateModal() {
    setEditingRow(null)
    setModalMode('create')
    setMessage('')
    setLinkOpen(false)
    save.reset()
  }

  function openEditModal(row: Row) {
    setEditingRow(row)
    setModalMode('edit')
    setMessage('')
    setLinkOpen(false)
    save.reset()
  }

  function closeModal() {
    setModalMode(null)
    setEditingRow(null)
    setMessage('')
    setLinkOpen(false)
  }

  function saveSelection() {
    const sel = window.getSelection()
    if (sel?.rangeCount && editor.current?.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      selection.current = sel.getRangeAt(0).cloneRange()
    }
  }

  function applyTextColor(color: string) {
    const safe = safeColor(color)
    if (!safe || !editor.current) return
    editor.current.focus()
    const range = selection.current
    if (range && editor.current.contains(range.commonAncestorContainer)) {
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
    }
    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand('foreColor', false, safe)
    saveSelection()
  }

  function addLink() {
    const href = normalizeSafeHref(url)
    if (!href || !linkLabel.trim()) {
      setMessage('Nhập cụm từ và liên kết HTTP(S).')
      return
    }
    const anchor = document.createElement('a')
    anchor.href = href
    anchor.target = '_blank'
    anchor.rel = 'noreferrer'
    anchor.textContent = linkLabel
    const range = selection.current
    if (range && editor.current?.contains(range.commonAncestorContainer)) {
      range.deleteContents()
      range.insertNode(anchor)
    } else editor.current?.append(anchor)
    setLinkOpen(false)
    setMessage('')
    editor.current?.focus()
    saveSelection()
  }

  const nextSuggestedOrdinal =
    list.length > 0
      ? String(Math.max(...list.map((r) => Number(r.assignmentNumber) || 0)) + 1)
      : '1'

  return (
    <ThemedSection as="section" theme="amber" className="wf teacher-page">
      <PageHeader title="Bài tập về nhà" />

      {tabs(
        [
          ['students', 'Bài tập học viên'],
          ['assign', 'Giao bài'],
        ],
        subTab,
        setSubTab,
        'Phân mục bài tập về nhà',
      )}

      {subTab === 'students' ? (
        <>
          <div className="wf-bar staff-filter-panel">
            {search('Tìm lớp theo mã', picker.query, picker.setQuery, {
              icon: <Search size={16} aria-hidden="true" />,
            })}
            {select(
              'Lớp',
              picker.classId,
              (v) => {
                picker.setClass(v)
                setAssignment('')
              },
              picker.options,
              'Chọn',
              { truncateValue: true },
            )}
            {select(
              'Bài tập',
              assignment,
              setAssignment,
              list.map((r) => [keyOf(r, 'assignmentId'), 'BTVN ' + text(r, 'assignmentNumber')]),
              'Chọn BTVN',
              !picker.classId,
            )}
          </div>
          {feedback(picker.classes, catalog, data, save)}
          {table(
            [
              { label: 'Họ và tên', tone: 'emphasis' },
              { label: 'Liên kết bài nộp', tone: 'support' },
              { label: 'Trạng thái', tone: 'status' },
              'Nhận xét',
            ],
            roster.map((r) => {
              const id = keyOf(r, 'enrollmentId'),
                href = safeLink(text(r, 'submissionUrl')),
                form = 'review-' + id
              return {
                key: id + text(r, 'version'),
                cells: [
                  text(r, 'fullName'),
                  href ? (
                    <a
                      className="wf-link section-row-action"
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Xem bài nộp
                    </a>
                  ) : (
                    <span className="table-muted">Chưa có link nộp</span>
                  ),
                  <select
                    key="status"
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
                      <button
                        className="section-row-action"
                        disabled={!can('assignments.grade') || save.isPending}
                      >
                        Lưu
                      </button>
                    </form>
                  </div>,
                ],
              }
            }),
            assignment ? 'Chưa có học viên trong lớp.' : 'Lớp chưa có bài tập về nhà.',
          )}
        </>
      ) : (
        <>
          <div className="wf-bar staff-filter-panel teacher-assign-bar">
            {select(
              'Lớp',
              picker.classId,
              (v) => {
                picker.setClass(v)
                setAssignment('')
              },
              picker.options,
              'Chọn lớp',
              { truncateValue: true },
            )}
            {can('assignments.create') && (
              <button
                type="button"
                className="primary staff-action-shine teacher-assign-add"
                disabled={!picker.classId}
                onClick={openCreateModal}
              >
                <Plus size={16} aria-hidden="true" />
                Thêm bài tập
              </button>
            )}
          </div>

          {feedback(picker.classes, catalog, save)}

          {!picker.classId ? (
            <p className="teacher-work-empty">Chọn lớp để xem và giao bài tập về nhà.</p>
          ) : list.length === 0 ? (
            <p className="teacher-work-empty">
              Lớp chưa có bài tập về nhà nào. Bấm “Thêm bài tập” để giao bài cho lớp.
            </p>
          ) : (
            <div className="teacher-work-list">
              {list.map((row) => {
                const rowId = keyOf(row, 'assignmentId')
                const code = formatHomeworkCode(text(row, 'assignmentNumber'))
                const safeHtml = sanitizeHomeworkHtml(text(row, 'richContent'))
                const expanded = Boolean(expandedCards[rowId])
                const detailsId = 'teacher-work-details-' + rowId
                return (
                  <article key={rowId} className="teacher-work-card" data-expanded={expanded}>
                    <header className="teacher-work-header">
                      <button
                        type="button"
                        className="teacher-work-toggle"
                        aria-expanded={expanded}
                        aria-controls={detailsId}
                        onClick={() =>
                          setExpandedCards((prev) => ({ ...prev, [rowId]: !prev[rowId] }))
                        }
                      >
                        <span className="teacher-work-summary">
                          <span className="teacher-work-code">{code}</span>
                        </span>
                        <span className="teacher-work-chevron" aria-hidden="true">
                          <ChevronDown size={16} />
                        </span>
                      </button>

                      {can('assignments.update') && (
                        <button
                          type="button"
                          className="teacher-work-edit"
                          onClick={() => openEditModal(row)}
                        >
                          <Pencil size={14} aria-hidden="true" />
                          <span>Sửa</span>
                        </button>
                      )}
                    </header>

                    <div
                      id={detailsId}
                      className="teacher-work-panel"
                      data-expanded={expanded}
                      hidden={!expanded}
                    >
                      <div
                        className="teacher-work-sheet"
                        dangerouslySetInnerHTML={{ __html: safeHtml }}
                      />
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      {modalMode &&
        dialog(
          modalMode === 'edit' ? 'Sửa bài tập về nhà' : 'Thêm bài tập về nhà',
          closeModal,
          <form
            key={modalMode === 'edit' ? keyOf(editingRow ?? {}, 'assignmentId') : 'create-hw'}
            onSubmit={(e) => {
              const f = values(e),
                root = editor.current
              if (!root?.innerText.trim()) {
                setMessage('Nhập nội dung bài tập.')
                return
              }
              const richContent = cleanHomeworkRoot(root)
              const assignmentNumber = Number(f.ordinal)
              if (modalMode === 'edit' && editingRow) {
                const editId = keyOf(editingRow, 'assignmentId')
                save.mutate(
                  () =>
                    localWorkflow.put(teacherPath + 'assignments/' + routeId(editId), {
                      assignmentNumber,
                      richContent,
                      version: editingRow.version,
                    }),
                  {
                    onSuccess: () => {
                      closeModal()
                    },
                  },
                )
                return
              }
              save.mutate(
                () =>
                  localWorkflow.post(teacherPath + 'assignments', {
                    classId: picker.classId,
                    assignmentNumber,
                    richContent,
                  }),
                {
                  onSuccess: (result) => {
                    const createdId = keyOf(result as Record<string, unknown>, 'assignmentId')
                    closeModal()
                    setAssignment(createdId)
                    setExpandedCards((prev) => ({ ...prev, [createdId]: true }))
                  },
                },
              )
            }}
          >
            {field(
              'Số thứ tự BTVN',
              'ordinal',
              modalMode === 'edit' && editingRow
                ? text(editingRow, 'assignmentNumber')
                : nextSuggestedOrdinal,
              'number',
              true,
              { min: 1 },
            )}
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
                  className="section-row-action"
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
                className="section-row-action"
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
              <span className="teacher-color-group" role="group" aria-label="Đổi màu chữ">
                {colorPresets.map(([hex, label]) => (
                  <button
                    key={hex}
                    type="button"
                    className="teacher-color-swatch"
                    title={label}
                    aria-label={'Màu chữ: ' + label}
                    style={{ backgroundColor: hex }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextColor(hex)}
                  />
                ))}
                <label className="teacher-color-custom" title="Chọn màu chữ tùy chỉnh">
                  <span>Màu</span>
                  <input
                    type="color"
                    aria-label="Chọn màu chữ tùy chỉnh"
                    value={customColor}
                    onMouseDown={saveSelection}
                    onChange={(e) => {
                      setCustomColor(e.target.value)
                      applyTextColor(e.target.value)
                    }}
                  />
                </label>
              </span>
            </div>
            <div
              className="assignment-editor"
              ref={editor}
              role="textbox"
              aria-label="Nội dung bài tập"
              aria-multiline="true"
              contentEditable
              suppressContentEditableWarning
              onMouseUp={saveSelection}
              onKeyUp={saveSelection}
              onPaste={(e) => {
                e.preventDefault()
                if (!editor.current) return
                const html = e.clipboardData.getData('text/html')
                const cleaned = html ? sanitizeHomeworkHtml(html) : ''
                if (cleaned) {
                  insertHtmlAtEditorSelection(editor.current, cleaned)
                } else {
                  const plainText = e.clipboardData.getData('text/plain')
                  if (plainText) {
                    insertHtmlAtEditorSelection(editor.current, plainTextToHomeworkHtml(plainText))
                  }
                }
                saveSelection()
              }}
            />
            {linkOpen && (
              <div className="wf-bar staff-filter-panel">
                <label className="wf-field">
                  Cụm từ hiển thị
                  <input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} />
                </label>
                <label className="wf-field">
                  Liên kết
                  <input value={url} onChange={(e) => setUrl(e.target.value)} />
                </label>
                <button type="button" className="section-row-action" onClick={addLink}>
                  Chèn
                </button>
              </div>
            )}
            {message && <p role="alert">{message}</p>}
            {feedback(save)}
            {formActions(closeModal, save.isPending, modalMode === 'edit' ? 'Lưu thay đổi' : 'Giao bài')}
          </form>,
        )}
    </ThemedSection>
  )
}
