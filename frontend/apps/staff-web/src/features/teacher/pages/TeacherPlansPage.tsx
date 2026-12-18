import { useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { rows, keyOf, text } from '@/services/api/workflowData'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery } from '@/features/training/hooks/useTraining'
import { feedback, table, select, search } from '@/shared/workflow'
import './TeacherPortal.css'

const teachingStates = [
  ['UPCOMING', 'Sắp dạy'],
  ['TEACHING', 'Đang dạy'],
  ['COMPLETED', 'Hoàn thành'],
] as const
export function TeacherPlansPage() {
  const [q, setQ] = useState(''),
    [status, setStatus] = useState(''),
    [today, setToday] = useState(false),
    [selected, setClass] = useState('')
  const classes = useTrainingQuery(['assigned', status], () => trainingApi.assignedClasses(status))
  const options = (classes.data?.items ?? []).map((r) => [r.classId, r.classCode + ' – ' + r.courseName] as const)
  const classId = options.some(([id]) => id === selected) ? selected : options[0]?.[0] || ''
  const params = { classId, q, teachingStatus: status || undefined, todayOnly: today }
  const plans = useTrainingQuery(['plans', params], () => trainingApi.teachingPlans(params), !!classId)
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
            setClass('')
          },
          teachingStates,
          'Tất cả',
        )}
        {select('Lớp', classId, setClass, options, 'Chọn', { truncateValue: true })}
        <label className="teacher-today-filter">
          <input type="checkbox" checked={today} onChange={(e) => setToday(e.target.checked)} />
          Buổi dạy hôm nay
        </label>
      </div>
      {feedback(classes, plans)}
      {table(
        [
          { label: 'Buổi', tone: 'emphasis' },
          { label: 'Chủ đề', tone: 'support' },
          'Nội dung',
        ],
        rows(plans.data).map((r) => ({
          key: keyOf(r, 'sessionId'),
          cells: [
            text(r, 'sessionNumber'),
            text(r, 'topic'),
            <div key="content" style={{ whiteSpace: 'pre-line' }}>{text(r, 'content')}</div>,
          ],
        })),
        classId ? 'Không có buổi phù hợp.' : 'Chọn lớp để xem kế hoạch.',
      )}
    </ThemedSection>
  )
}
