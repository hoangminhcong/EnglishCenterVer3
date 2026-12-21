import { useState } from 'react'
import { matchText } from '@english-center/utils'
import { CalendarCheck, ClipboardList, Clock, Search, Users } from 'lucide-react'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery } from '@/features/training/hooks/useTraining'
import type { ProgressCommitment } from '@/features/training/types/training.types'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { getInitials } from '@/shared/utils/staffFormatters'
import { feedback, search, select, table } from '@/shared/workflow'
import { useClassPicker } from '../api/teacherWorkflow'
import './TeacherPortal.css'
import './TeacherProgressPage.css'

const commitment = {
  VALID: { label: 'Đang cam kết', tone: 'green' },
  AT_RISK: { label: 'Có nguy cơ', tone: 'amber' },
  LOST: { label: 'Mất cam kết', tone: 'red' },
  UNDETERMINED: { label: 'Chưa xác định', tone: 'slate' },
} satisfies Record<ProgressCommitment, { label: string; tone: string }>

const commitmentOptions = Object.entries(commitment).map(([id, { label }]) => [id, label] as const)

function progressCount(value: number, warning: boolean) {
  if (!warning) return value
  return (
    <span className="teacher-progress-warning">
      {value}<span className="sr-only">, chạm ngưỡng cảnh báo cam kết</span>
    </span>
  )
}

function score(value: number | null, passing: number | null) {
  if (value == null) return null
  const result = passing == null ? undefined : value >= passing ? 'pass' : 'fail'
  return (
    <span className="teacher-progress-score" data-result={result}>
      {value}
      {result && <span className="sr-only">{result === 'pass' ? ' điểm, đạt' : ' điểm, chưa đạt'}</span>}
    </span>
  )
}

export function TeacherProgressPage() {
  const picker = useClassPicker()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const report = useTrainingQuery(
    ['teacher-class-progress', picker.classId],
    () => trainingApi.classProgress(picker.classId),
    Boolean(picker.classId),
  )
  const { summary, students, studentsToWatch } = report.data ?? {
    summary: undefined, students: [], studentsToWatch: 0,
  }
  const visible = students.filter(student =>
    (!status || student.commitmentStatus === status)
    && matchText(`${student.fullName} ${student.email}`, query),
  )
  const failedQuery = picker.classes.isError ? picker.classes : report.isError ? report : null

  return (
    <ThemedSection as="section" theme="ocean" className="wf teacher-page teacher-progress">
      <PageHeader title="Theo dõi lớp học" />
      <div className="wf-bar staff-filter-panel">
        {select('Chọn lớp', picker.classId, picker.setClass, picker.options, picker.options.length ? '' : 'Chưa có lớp', {
          truncateValue: true,
          disabled: !picker.options.length,
        })}
        {search('Tìm học viên', query, setQuery, {
          icon: <Search size={16} aria-hidden="true" />,
          placeholder: 'Nhập họ tên hoặc email',
        })}
        {select('Trạng thái cam kết', status, setStatus, commitmentOptions, 'Tất cả')}
        {summary && !failedQuery && (
          <div className="teacher-progress-meta" aria-label="Tổng quan lớp học">
            <span><Clock size={16} aria-hidden="true" />{summary.scheduleDays} ({summary.timeSlot})</span>
            <span>
              <CalendarCheck size={16} aria-hidden="true" />
              Đã học <strong>{summary.completedSessions}/{summary.totalSessions}</strong> buổi
              {summary.totalSessions > 0 && (
                <progress aria-label="Tiến độ buổi học" value={summary.completedSessions} max={summary.totalSessions} />
              )}
            </span>
            <span><ClipboardList size={16} aria-hidden="true" /><strong>{summary.assignmentCount}</strong> BTVN đã giao</span>
            <span><Users size={16} aria-hidden="true" />Sĩ số <strong>{students.length}</strong></span>
            <span className={`state-pill ${studentsToWatch ? 'amber' : 'green'}`}>
              {studentsToWatch ? `${studentsToWatch} học viên cần chú ý` : 'Không có học viên cần chú ý'}
            </span>
          </div>
        )}
      </div>
      {feedback(picker.classes, report)}
      {failedQuery && (
        <button type="button" className="section-row-action" onClick={() => void failedQuery.refetch()}>
          Thử lại
        </button>
      )}
      {!failedQuery && !picker.classes.isLoading && !report.isLoading && (
        <>
          {table(
            [
              { label: 'Họ tên / Email', tone: 'emphasis' },
              { label: 'Trạng thái cam kết', tone: 'status' },
              'Bài tập đã đạt', 'Bài tập còn thiếu', 'Buổi đã học', 'Buổi đã nghỉ',
              { label: 'Điểm giữa khóa', tone: 'support' },
              { label: 'Điểm cuối khóa', tone: 'support' },
            ],
            visible.map(student => {
              const { label, tone } = commitment[student.commitmentStatus]
              const name = student.fullName.trim()
              const { missingAssignments, attendedSessions, absentSessions } = student
              const markedSessions = attendedSessions + absentSessions
              return {
                key: student.enrollmentId,
                cells: [
                  <div key="student" className="teacher-progress-student">
                    <span className="teacher-progress-avatar" aria-hidden="true">
                      {getInitials(name.split(/\s+/).slice(0, 2).join(' '))}
                    </span>
                    <div>
                      {name || '—'}
                      <small>{student.email}</small>
                    </div>
                  </div>,
                  <span key="commitment" className={`state-pill ${tone}`}>{label}</span>,
                  student.passedAssignments,
                  progressCount(missingAssignments, missingAssignments >= 2),
                  attendedSessions,
                  progressCount(absentSessions, absentSessions * 100 > markedSessions * 15),
                  score(student.midScore, summary?.passingScore ?? null),
                  score(student.finalScore, summary?.passingScore ?? null),
                ],
              }
            }),
            students.length ? 'Không có học viên khớp với bộ lọc.'
              : picker.classId ? 'Lớp chưa có học viên ghi danh.' : 'Bạn chưa có lớp được phân công.',
          )}
          {summary && (
            <p className="teacher-progress-footer" role="status">
              Hiển thị {visible.length} / {students.length} học viên
              {summary.passingScore != null && ` · Mốc điểm đạt từ ${summary.passingScore}`}
            </p>
          )}
        </>
      )}
    </ThemedSection>
  )
}
