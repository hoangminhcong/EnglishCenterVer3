import { useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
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
  const classes = rows(list.data)

  return (
    <ThemedSection as="section" theme="indigo" className="wf sales-page">
      <PageHeader
        title="Lớp đang mở"
        badge={list.isSuccess && <span className="count-badge section-count">{classes.length} lớp</span>}
      />
      <div className="wf-bar staff-filter-panel">
        {search('Tìm kiếm theo mã lớp', q, setQ, { icon: <Search size={16} aria-hidden="true" /> })}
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
          { label: 'Mã lớp', tone: 'emphasis' },
          'Khóa học',
          'Cơ sở',
          'Lịch học',
          { label: 'Ngày khai giảng', tone: 'support' },
          'Giảng viên',
          { label: 'Sĩ số', tone: 'support' },
          { label: 'Trạng thái', tone: 'status' },
        ],
        classes.map((r) => ({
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
    </ThemedSection>
  )
}
