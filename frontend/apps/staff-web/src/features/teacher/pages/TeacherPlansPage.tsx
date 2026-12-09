import { useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useResource, rows, keyOf, text } from '@/services/api/workflow'
import { feedback, table, select, search } from '@/shared/workflow'
import { teacherPath, teachingStates, useClassPicker } from '../api/teacherWorkflow'
import './TeacherPortal.css'
export function TeacherPlansPage() {
  const [q, setQ] = useState(''),
    [status, setStatus] = useState('TEACHING'),
    [today, setToday] = useState(false),
    picker = useClassPicker(status)
  const plans = useResource(
    teacherPath + 'teaching-plans',
    { classId: picker.classId, q, teachingStatus: status, todayOnly: today },
    !!picker.classId,
  )
  return (
    <ThemedSection as="section" theme="indigo" className="wf teacher-page">
      <PageHeader title="Kế hoạch giảng dạy" />
      <div className="wf-bar staff-filter-panel">
        {search('Tìm kiếm buổi', q, setQ, { icon: <Search size={16} aria-hidden="true" /> })}
        {select(
          'Trạng thái lớp',
          status,
          (v) => {
            setStatus(v)
            picker.setClass('')
          },
          teachingStates,
          'Tất cả',
        )}
        {select('Lớp', picker.classId, picker.setClass, picker.options, 'Chọn', { truncateValue: true })}
        <label className="teacher-today-filter">
          <input type="checkbox" checked={today} onChange={(e) => setToday(e.target.checked)} />
          Buổi dạy hôm nay
        </label>
      </div>
      {feedback(picker.classes, plans)}
      {table(
        [
          { label: 'Buổi', tone: 'emphasis' },
          { label: 'Chủ đề', tone: 'support' },
          'Nội dung',
        ],
        rows(plans.data).map((r) => ({
          key: keyOf(r, 'sessionId'),
          cells: [text(r, 'sessionNumber'), text(r, 'topic'), text(r, 'content')],
        })),
        picker.classId ? 'Không có buổi phù hợp.' : 'Chọn lớp để xem kế hoạch.',
      )}
    </ThemedSection>
  )
}
