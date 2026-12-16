import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery, useTrainingSave } from '@/features/training/hooks/useTraining'
import { object, rows, keyOf, text, type Row } from '@/services/api/workflowData'
import {
  feedback,
  table,
  tabs,
  search,
  select,
  field,
  dialog,
  values,
  formActions,
} from '@/shared/workflow'
import { useClassPicker, localDate } from '../api/teacherWorkflow'
import './TeacherPortal.css'
const parts = [
  ['p1', 'P1', 6],
  ['p2', 'P2', 25],
  ['p3', 'P3', 39],
  ['p4', 'P4', 30],
  ['p5', 'P5', 30],
  ['p6', 'P6', 16],
  ['p7s', 'P7 đơn', 29],
  ['p7d', 'P7 đôi/ba', 25],
] as const
function part(row: Row, key: string) {
  const value = object(row.partBreakdown)[key] ?? row[key]
  return value == null
    ? ''
    : typeof value === 'object'
      ? text(object(value), 'correct')
      : String(value)
}
export function TeacherGradebookPage() {
  const { can } = useStaffAuth()
  const picker = useClassPicker()
  const [category, setCategory] = useState<'MID' | 'FINAL'>('MID')
  const [edit, setEdit] = useState<{ row: Row; category: 'MID' | 'FINAL' } | null>(null)
  const grades = useTrainingQuery(
    ['teacher-grades', picker.classId, category],
    () => trainingApi.grades(picker.classId, category),
    !!picker.classId,
  )
  const save = useTrainingSave()
  return (
    <ThemedSection as="section" theme="violet" className="wf teacher-page">
      <PageHeader title="Bảng điểm" />
      {tabs(
        [
          ['MID', 'Middle Test'],
          ['FINAL', 'Final Test'],
        ],
        category,
        setCategory,
        'Kỳ kiểm tra',
      )}
      <div className="wf-bar staff-filter-panel">
        {search('Tìm lớp theo mã', picker.query, picker.setQuery, { icon: <Search size={16} aria-hidden="true" /> })}
        {select('Lớp', picker.classId, picker.setClass, picker.options, 'Chọn', { truncateValue: true })}
      </div>
      <div
        key={category}
        className="tab-panel"
        role="region"
        aria-label={category === 'MID' ? 'Middle Test' : 'Final Test'}
      >
        {feedback(picker.classes, grades)}
        {!grades.isLoading &&
          !grades.isError &&
          table(
            [
              { label: 'Học viên', tone: 'emphasis' },
              ...parts.slice(0, 4).map(([, label, max]) => label + ' (' + max + ')'),
              { label: 'Số câu đúng phần nghe', tone: 'support' },
              ...parts.slice(4).map(([, label, max]) => label + ' (' + max + ')'),
              { label: 'Số câu đúng phần đọc', tone: 'support' },
              'Điểm nghe quy đổi',
              'Điểm đọc quy đổi',
              { label: 'Tổng điểm', tone: 'emphasis' },
              'Thao tác',
            ],
            rows(grades.data, 'rows').map((r) => ({
              key: keyOf(r, 'enrollmentId'),
              cells: [
                text(r, 'fullName'),
                ...parts.slice(0, 4).map(([k]) => part(r, k)),
                text(r, 'listeningRaw', 'rawListening'),
                ...parts.slice(4).map(([k]) => part(r, k)),
                text(r, 'readingRaw', 'rawReading'),
                text(r, 'listeningScore'),
                text(r, 'readingScore'),
                text(r, 'totalScore'),
                <button
                  key="edit"
                  type="button"
                  className="section-row-action"
                  disabled={
                    r.canEdit === false || !can(r.gradeId ? 'grades.update' : 'grades.create')
                  }
                  onClick={() => {
                    save.reset()
                    setEdit({ row: r, category })
                  }}
                >
                  Sửa
                </button>,
              ],
            })),
            picker.classId ? 'Chưa có học viên.' : 'Chọn lớp để xem điểm.',
          )}
      </div>
      {edit &&
        dialog(
          edit.category === 'MID' ? 'Điểm Middle Test' : 'Điểm Final Test',
          () => setEdit(null),
          <form
            onSubmit={(e) => {
              const f = values(e),
                row = edit.row,
                partBreakdown = Object.fromEntries(parts.map(([k]) => [k, Number(f[k])]))
              save.mutate(
                () =>
                  row.gradeId
                    ? trainingApi.updateGrade(String(row.gradeId), {
                        partBreakdown,
                        version: row.version,
                        changeReason: f.changeReason,
                      })
                    : trainingApi.createGrades({
                        classId: picker.classId,
                        category: edit.category,
                        examDate: f.examDate,
                        entries: [{ enrollmentId: row.enrollmentId, partBreakdown }],
                      }),
                { onSuccess: () => setEdit(null) },
              )
            }}
          >
            <h2>{text(edit.row, 'fullName')}</h2>
            <div className="wf-grid">
              {parts.map(([k, l, max]) => (
                <div key={k}>
                  {field(l + ' (0–' + max + ')', k, part(edit.row, k), 'number', true, {
                    min: 0,
                    max,
                  })}
                </div>
              ))}
              {edit.row.gradeId
                ? field('Lý do sửa', 'changeReason', '', 'text', true)
                : field('Ngày thi', 'examDate', localDate(), 'date', true)}
            </div>
            {feedback(save)}
            {formActions(() => setEdit(null), save.isPending)}
          </form>,
        )}
    </ThemedSection>
  )
}
