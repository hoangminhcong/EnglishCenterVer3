import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import {
  localWorkflow,
  useResource,
  useSave,
  rows,
  keyOf,
  routeId,
  text,
  type Row,
} from '@/services/api/workflow'
import {
  feedback,
  table,
  select,
  choices,
  dialog,
  field,
  formActions,
  values,
} from '@/shared/workflow'
export function AcademicCourseContentPage() {
  const { can } = useStaffAuth()
  const [selected, setCourse] = useState(''),
    [editing, setEditing] = useState<Row | null>(null),
    courses = useResource('/staff/courses', { context: 'CURRICULUM' }),
    options = choices(rows(courses.data), 'courseId', 'name'),
    course = options.some(([id]) => id === selected) ? selected : options[0]?.[0] || '',
    syllabus = useResource('/staff/academic/course-syllabi', { courseId: course }, !!course),
    save = useSave()
  return (
    <section className="wf">
      <h1>Quản lý nội dung đào tạo</h1>
      <div className="wf-bar">
        {select('Khóa học', course, setCourse, options)}
        <button
          disabled={!course || !can('course-content.update')}
          className="primary"
          onClick={() => {
            save.reset()
            setEditing({})
          }}
        >
          Tạo buổi mới
        </button>
      </div>
      {feedback(courses, syllabus)}
      {table(
        ['Buổi số', 'Tiêu đề buổi học', 'Nội dung buổi học', 'BTVN số', 'Thao tác'],
        rows(syllabus.data, 'sessions').map((r) => ({
          key: keyOf(r, 'sessionId'),
          cells: [
            text(r, 'sessionNumber'),
            text(r, 'title'),
            text(r, 'content'),
            text(r, 'homeworkNumber'),
            <button key="edit"
              disabled={!can('course-content.update')}
              onClick={() => {
                save.reset()
                setEditing(r)
              }}
            >
              Sửa
            </button>,
          ],
        })),
      )}
      {editing &&
        dialog(
          keyOf(editing, 'sessionId') ? 'Sửa buổi' : 'Tạo buổi mới',
          () => setEditing(null),
          <form
            onSubmit={(e) => {
              const f = values(e),
                id = keyOf(editing, 'sessionId'),
                path = '/staff/academic/courses/' + routeId(course) + '/sessions',
                payload = {
                  sessionNumber: Number(f.sessionNumber),
                  homeworkNumber: f.homeworkNumber ? Number(f.homeworkNumber) : null,
                  title: f.title,
                  content: f.content,
                }
              save.mutate(
                () =>
                  id
                    ? localWorkflow.patch(path + '/' + routeId(id), { ...payload, version: editing.version })
                    : localWorkflow.post(path, payload),
                { onSuccess: () => setEditing(null) },
              )
            }}
          >
            <div className="wf-grid">
              {field('Số buổi', 'sessionNumber', editing.sessionNumber, 'number', true, { min: 1 })}
              {field('Số thứ tự BTVN', 'homeworkNumber', editing.homeworkNumber, 'number', false, {
                min: 1,
              })}
              {field('Chủ đề', 'title', editing.title, 'text', true)}
              <label className="wf-field wf-wide">
                Nội dung
                <textarea name="content" defaultValue={text(editing, 'content')} required />
              </label>
            </div>
            {feedback(save)}
            {formActions(() => setEditing(null), save.isPending)}
          </form>,
        )}
    </section>
  )
}
