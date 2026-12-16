import { useState } from 'react'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useSalesQuery } from '../hooks/useSalesCrm'
import { salesApi } from '../services/salesApi'
import { rows, text, keyOf } from '@/services/api/workflowData'
import { select, search, choices, choice, table, feedback } from '@/shared/workflow'
export function SalesCoursesPage() {
  const [q, setQ] = useState(''),
    [course, setCourse] = useState(''),
    [branch, setBranch] = useState(''),
    [status, setStatus] = useState(''),
    [month, setMonth] = useState(''),
    [year, setYear] = useState('')
  const filter = { q, courseId: course, branchId: branch, recruitmentStatus: status, month, year }
  const list = useSalesQuery(['classes', filter], () => salesApi.classes(filter)),
    branches = useSalesQuery(['branches'], salesApi.branches),
    courses = useSalesQuery(['options', 'SINGLE'], () => salesApi.options({ kind: 'SINGLE' }))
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
            text(r, 'classCode', 'code'),
            text(r, 'courseName', 'course'),
            text(r, 'branchName', 'branch'),
            text(r, 'scheduleLabel', 'schedule'),
            text(r, 'startDate', 'startsOn'),
            text(r, 'teacherName', 'teacher'),
            text(r, 'enrolledCount', 'occupancy') + '/' + text(r, 'capacity'),
            { OPEN: 'Đang tuyển sinh', CLOSED: 'Ngừng tuyển sinh' }[text(r, 'recruitmentStatus')] ??
              text(r, 'recruitmentStatus'),
          ],
        })),
      )}
    </ThemedSection>
  )
}
