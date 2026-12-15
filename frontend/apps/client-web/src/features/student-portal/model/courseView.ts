import { useMatch } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import fixture from '../demo/studentCourse.json'
import { useStudentPortalData } from '../hooks/useStudentPortal'
import { resolveStudentAttendanceStatus } from './studentPortal.schema'
import {
  ATTENDANCE_STATUS_LABELS,
  STUDENT_LEARNING_STATUS_LABELS,
  type CourseRequest,
  type AssignmentWithSubmission,
  type StudentPortalDataset,
  type OfficialExamRecord,
} from './studentPortal.types'
import { formatFullDateVi, formatShortWeekdayDate } from '../utils/portalDateUtils'

export interface CourseAssignment {
  id: string
  code: string
  title: string
  instructions: string
  status: string
  driveLink: string
  missing?: boolean
  paragraphs?: { kind: string; runs: { style: string; text: string }[] }[]
  original?: AssignmentWithSubmission
}

interface CourseView {
  studentName: string
  status: string
  goal: string
  courseDetails: string[][]
  dashboard: string[][]
  totals: number[]
  attendanceTotals: number[]
  attendance: string[][]
  grades: { name: string; values: (number | null)[] | null }[]
  assignments: CourseAssignment[]
  enrollmentId?: string
}

const demoKey = 'ec.student-course.demo.v1'
type DemoChanges = {
  links: Record<string, string>
  requests: Partial<Record<CourseRequest['type'], CourseRequest>>
}

function readChanges(): DemoChanges {
  let saved: string | null
  try {
    saved = localStorage.getItem(demoKey)
  } catch {
    return { links: {}, requests: {} }
  }
  if (saved) {
    try {
      const changes = JSON.parse(saved)
      if (changes?.links && changes?.requests) return changes
    } catch {
      /* An older or interrupted demo save can be recreated. */
    }
  }
  return { links: {}, requests: {} }
}

function demoView(): CourseView {
  const { links } = readChanges()
  const assignments = fixture.assignments.map((a) => ({
    ...a,
    instructions: '',
    id: a.code,
    driveLink: links[a.code] ?? a.driveLink,
    status: links[a.code] ? 'submitted' : a.status,
  }))
  const totals = assignmentTotals(assignments)
  const dashboard = fixture.dashboard.map((c) => [...c])
  dashboard[1][1] = totals[1] + '/' + totals[0]
  dashboard[1][2] = `Đạt ${totals[2]}, chưa đạt ${totals[3]}, còn thiếu ${totals[4]}`
  return { ...fixture, enrollmentId: 'EC-S01-demo', totals, dashboard, assignments }
}

function gradeRow(data: StudentPortalDataset, type: 'mid' | 'final') {
  const official = type === 'mid' ? data.examResults.midTerm : data.examResults.finalTerm
  const fallback = data.assessmentGrades?.find((g) => g.category === type && g.totalScore != null)
  const record = official ?? fallback
  const name = type === 'mid' ? 'Mid Test' : 'Final Test'
  if (!record || (official && !official.isConfirmed)) return { name, values: null }
  const parts = official?.parts ?? fallback?.partBreakdown
  const score = (k: keyof OfficialExamRecord['parts']) =>
    parts?.[k]?.total ? parts[k].correct : null
  const sum = (...points: (number | null)[]) =>
    points.every((v): v is number => v !== null) ? points.reduce((a, b) => a + b, 0) : null
  const lc = [score('p1'), score('p2'), score('p3'), score('p4')]
  // Some grade sheets report all 25 double/triple passage questions in one column.
  const pairedPassages = parts?.p7d?.total === 25 && !parts.p7t?.total
    ? score('p7d')
    : sum(score('p7d'), score('p7t'))
  const rc = [score('p5'), score('p6'), score('p7s'), pairedPassages]
  return {
    name,
    values: [
      ...lc,
      sum(...lc),
      ...rc,
      sum(...rc),
      official?.lcScore ?? fallback?.listeningScore ?? null,
      official?.rcScore ?? fallback?.readingScore ?? null,
      record.totalScore,
    ],
  }
}

function assignmentTotals(assignments: Pick<CourseAssignment, 'status' | 'missing'>[]) {
  const count = (status: string) => assignments.filter((a) => a.status === status).length
  return [
    assignments.length,
    assignments.length - count('todo'),
    count('passed'),
    count('failed'),
    assignments.filter((a) => a.missing).length,
  ]
}

function liveView(data: StudentPortalDataset): CourseView | undefined {
  const c = data.classInfo
  if (!data.hasEnrollment || !c) return
  const { student } = data
  const assignments = data.assignments
    .filter((a) => a.isUnlocked)
    .sort((a, b) => b.sessionNumber - a.sessionNumber)
    .map((a) => ({
      id: a.id,
      code: a.code,
      title: a.title,
      instructions: a.instructions ?? '',
      status: a.submission.status,
      driveLink: a.submission.driveLink ?? '',
      missing: a.isOverdue && a.submission.status === 'todo',
      original: a,
    }))
  const totals = assignmentTotals(assignments)
  const statuses = data.attendance.map((a) =>
    resolveStudentAttendanceStatus(a.status, a.teacherStatus),
  )
  const attendanceTotals = [
    c.totalSessions,
    statuses.filter((s) => s === 'on').length,
    statuses.filter((s) => s === 'absent' || s === 'excused').length,
    statuses.filter((s) => s === 'late').length,
  ]
  const attendance = data.attendance.map((a, i) => [
    String(a.sessionNumber),
    formatShortWeekdayDate(a.date),
    a.lessonTitle,
    ATTENDANCE_STATUS_LABELS[statuses[i]],
    a.note || '—',
  ])
  const grades = [gradeRow(data, 'mid'), gradeRow(data, 'final')]
  const entry = student.entryScore.total,
    goal = student.goalScore.total
  const enrollment =
    data.enrollments?.find((e) => e.classId === c.id && e.status === 'active') ??
    data.enrollments?.find((e) => e.classId === c.id)
  return {
    studentName: student.fullName,
    status: student.learningStatus ? STUDENT_LEARNING_STATUS_LABELS[student.learningStatus] : '',
    goal: student.goalScore.lc || student.goalScore.rc
      ? `Mục tiêu: LC ${student.goalScore.lc}, RC ${student.goalScore.rc}, tổng ${goal}/990`
      : `Mục tiêu: ${goal}/990`,
    courseDetails: [
      ['Khóa học', c.courseName],
      ['Lớp', c.classCode],
      ['Giảng viên', c.teacherName],
      ['Cơ sở', c.branchName],
      ['Lịch học', [c.scheduleDays, c.scheduleTime].filter(Boolean).join(', ')],
      ['Khai giảng', formatFullDateVi(c.startDate)],
    ],
    dashboard: [
      ['Điểm đầu vào và lộ trình', `${entry || '—'}/${goal}`, `Đầu vào ${entry || 'chưa có'}, mục tiêu ${goal}`],
      [
        'Hoàn thành bài tập',
        `${totals[1]}/${totals[0]}`,
        `Đạt ${totals[2]}, chưa đạt ${totals[3]}, còn thiếu ${totals[4]}`,
      ],
      [
        'Chuyên cần',
        attendanceTotals[1] + ' buổi',
        `Nghỉ ${attendanceTotals[2]}, muộn ${attendanceTotals[3]}`,
      ],
      [
        'Kết quả thi',
        grades[0].values ? 'Mid ' + grades[0].values.at(-1) : 'Chưa có',
        `Final: ${grades[1].values?.at(-1) ?? 'chưa có'}. Mục tiêu ${goal}`,
      ],
    ],
    totals,
    attendanceTotals,
    attendance,
    grades,
    assignments,
    enrollmentId: enrollment?.id,
  }
}

export function useCourseView() {
  const demo = Boolean(useMatch('/demo/student/*'))
  const real = useStudentPortalData(!demo)
  const client = useQueryClient()
  const queryKey = ['student-course-preview'] as const
  const preview = useQuery({ queryKey, queryFn: demoView, enabled: demo })
  const selected = demo ? preview : real
  return {
    demo,
    view: demo ? preview.data : real.data && liveView(real.data),
    loading: selected.isPending,
    error: selected.isError,
    retry: selected.refetch,
    studentName: real.data?.student.fullName ?? '',
    demoBranches: fixture.branches,
    saveDemo(change: (state: DemoChanges) => void) {
      if (!demo) throw new Error('Thao tác chỉ dành cho bản mẫu.')
      const state = readChanges()
      change(state)
      localStorage.setItem(demoKey, JSON.stringify(state))
      client.setQueryData(queryKey, demoView())
    },
  }
}
