import { useState } from 'react'
import { useResource, rows, keyOf, text } from '@/services/api/workflow'
import { feedback, table, select, search } from '@/shared/workflow'
import { teacherPath, teachingStates, useClassPicker } from '../api/teacherWorkflow'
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
    <section className="wf">
      <h1>Kế hoạch giảng dạy</h1>
      <div className="wf-bar">
        {search('Tìm kiếm buổi', q, setQ)}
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
        {select('Lớp', picker.classId, picker.setClass, picker.options)}
        <label>
          <input type="checkbox" checked={today} onChange={(e) => setToday(e.target.checked)} />{' '}
          Buổi dạy hôm nay
        </label>
      </div>
      {feedback(picker.classes, plans)}
      {table(
        ['Buổi', 'Chủ đề', 'Nội dung'],
        rows(plans.data).map((r) => ({
          key: keyOf(r, 'sessionId'),
          cells: [text(r, 'sessionNumber'), text(r, 'topic'), text(r, 'content')],
        })),
        picker.classId ? 'Không có buổi phù hợp.' : 'Chọn lớp để xem kế hoạch.',
      )}
    </section>
  )
}
