import { useState } from 'react'
import { useResource, rows, text, keyOf } from '@/services/api/workflow'
import { select, search, choices, choice, table, feedback } from '@/shared/workflow'
export function SalesCoursesPage() {
  const [q, setQ] = useState(''),
    [course, setCourse] = useState(''),
    [branch, setBranch] = useState(''),
    [status, setStatus] = useState(''),
    [month, setMonth] = useState(''),
    [year, setYear] = useState('')
  const list = useResource('/staff/training/center-classes', {
      q,
      courseId: course,
      branchId: branch,
      recruitmentStatus: status,
      month,
      year,
    }),
    branches = useResource('/public/branches'),
    courses = useResource('/registration-options', { kind: 'SINGLE' })
  return (
    <section className="wf">
      <h1>Lớp đang mở</h1>
      <div className="wf-bar">
        {search('Tìm kiếm theo mã lớp', q, setQ)}
        {select(
          'Khóa học',
          course,
          setCourse,
          choices(rows(courses.data, 'products'), 'courseId', 'name'),
          'Tất cả',
        )}
        {select('Cơ sở', branch, setBranch, choices(rows(branches.data), 'id', 'name'), 'Tất cả')}
        {select(
          'Trạng thái',
          status,
          setStatus,
          [
            ['OPEN', 'Đang tuyển sinh'],
            ['CLOSED', 'Ngừng tuyển sinh'],
          ],
          'Tất cả',
        )}
        {select(
          'Tháng',
          month,
          setMonth,
          choice(Array.from({ length: 12 }, (_, i) => String(i + 1))),
          'Tất cả',
        )}
        {select(
          'Năm',
          year,
          setYear,
          choice(Array.from({ length: 9 }, (_, i) => String(new Date().getFullYear() - 4 + i))),
          'Tất cả',
        )}
      </div>
      {feedback(list, branches, courses)}
      {table(
        [
          'Mã lớp',
          'Khóa học',
          'Cơ sở',
          'Lịch học',
          'Ngày khai giảng',
          'Giảng viên',
          'Sĩ số',
          'Trạng thái',
        ],
        rows(list.data).map((r) => ({
          key: keyOf(r, 'classId'),
          cells: [
            text(r, 'code'),
            text(r, 'course', 'courseName'),
            text(r, 'branch', 'branchName'),
            text(r, 'schedule', 'scheduleLabel'),
            text(r, 'startsOn', 'startDate'),
            text(r, 'teacher', 'teacherName'),
            text(r, 'enrolledCount') + '/' + text(r, 'capacity'),
            { OPEN: 'Đang tuyển sinh', CLOSED: 'Ngừng tuyển sinh' }[text(r, 'recruitmentStatus')] ??
              text(r, 'recruitmentStatus'),
          ],
        })),
      )}
    </section>
  )
}
