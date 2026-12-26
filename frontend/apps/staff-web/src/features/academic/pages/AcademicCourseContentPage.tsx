import { useAcademicCourses } from '@/features/courses/hooks/useAcademicCourses'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { rows, keyOf, text, type Row } from '@/services/api/workflowData'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery, useTrainingSave } from '@/features/training/hooks/useTraining'
import {
  feedback,
  table,
  select,
  choices,
  dialog,
  field,
  formSelect,
  formActions,
  values,
} from '@/shared/workflow'
export function AcademicCourseContentPage() {
  const { can } = useStaffAuth()
  const [selected, setCourse] = useState(''),
    [editing, setEditing] = useState<Row | null>(null),
    courses = useAcademicCourses('CURRICULUM'),
    options = choices(rows(courses.data), 'id', 'name'),
    course = options.some(([id]) => id === selected) ? selected : options[0]?.[0] || '',
    syllabus = useTrainingQuery(['syllabus', course], () => trainingApi.syllabus(course), !!course),
    save = useTrainingSave()
  const limit = courses.data?.find((item) => item.id === course)?.sessionsCount
  return (
    <ThemedSection as="section" theme="amber" className="wf academic-page">
      <PageHeader
        title="Quản lý nội dung đào tạo"
        description="Nội dung từng buổi dùng chung cho tất cả lớp cùng tên khóa học, kể cả khi khác mã lớp hoặc cơ sở."
        actions={
          <button
            type="button"
            disabled={!course || !can('course-content.update')}
            className="primary staff-action-shine"
            onClick={() => {
              save.reset()
              setEditing({})
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Tạo buổi mới
          </button>
        }
      />
      <div className="wf-bar staff-filter-panel">
        {select('Khóa học', course, setCourse, options)}
      </div>
      {feedback(courses, syllabus)}
      {table(
        [
          { label: 'Buổi số', tone: 'emphasis' },
          { label: 'Tiêu đề buổi học', tone: 'emphasis' },
          'Nội dung buổi học',
          'Thao tác',
        ],
        rows(syllabus.data, 'sessions').map((r) => ({
          key: keyOf(r, 'sessionId'),
          cells: [
            text(r, 'sessionNumber'),
            text(r, 'title'),
            <div key="content" style={{ whiteSpace: 'pre-line' }}>{text(r, 'content')}</div>,
            <button
              key="edit"
              type="button"
              className="section-row-action"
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
                payload = {
                  sessionNumber: Number(f.sessionNumber),
                  activityType: f.activityType,
                  title: f.title,
                  content: f.content,
                }
              save.mutate(
                () =>
                  id
                    ? trainingApi.updateLesson(course, id, { ...payload, version: editing.version })
                    : trainingApi.createLesson(course, payload),
                { onSuccess: () => setEditing(null) },
              )
            }}
          >
            <div className="wf-grid">
              {field('Số buổi', 'sessionNumber', editing.sessionNumber, 'number', true, { min: 1, max: limit })}
              {formSelect('Loại buổi', 'activityType', [
                ['class', 'Học chính'], ['review', 'Ôn tập'], ['demo', 'Học thử'],
                ['mid', 'Giữa khóa'], ['final', 'Cuối khóa'],
              ], text(editing, 'activityType') || 'class')}
              {field('Chủ đề', 'title', editing.title, 'text', true, { maxLength: 200 })}
              <label className="wf-field wf-wide">
                Nội dung
                <textarea name="content" defaultValue={text(editing, 'content')} required />
              </label>
            </div>
            {feedback(save)}
            {formActions(() => setEditing(null), save.isPending)}
          </form>,
        )}
    </ThemedSection>
  )
}
