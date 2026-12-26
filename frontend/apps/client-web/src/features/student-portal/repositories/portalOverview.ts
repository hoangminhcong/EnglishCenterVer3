import { authSessionStore, clientRequest } from '@/features/auth/services/authService'
import { getWeekIndexFromStart } from '../utils/portalDateUtils'
import type {
  AssignmentSubmission, LessonActivityType, LessonSessionStatus, OfficialExamRecord, StudentClassInfo,
  StudentEnrollmentRecordDto, StudentPortalDataset, StudentProfile, TeacherAttendanceStatus,
} from '../model/studentPortal.types'

const learning = {
  WAITING_PLACEMENT: 'waiting_placement', STUDYING: 'studying', ON_HOLD: 'hold',
  COMPLETED: 'completed', STOPPED: 'dropped',
} as const
const statuses = {
  STUDYING: 'active', ON_HOLD: 'hold', COMPLETED: 'completed', STOPPED: 'dropped', TRANSFERRED: 'transferred',
} as const
const requestTypes = { REPEAT: 'retake', HOLD: 'hold', RETURN: 'resume', CONTINUE: 'resume' } as const
const requestStates = {
  PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled', COMPLETED: 'Completed',
} as const

type Enrollment = Pick<StudentEnrollmentRecordDto, 'enrollmentCode' | 'classId' | 'classCode' | 'courseId'
  | 'courseName' | 'branchId' | 'branchName' | 'agreedTuitionVnd'> & {
    enrollmentId: string; registeredAt: string; academicStatus: keyof typeof statuses; studying?: boolean
  }
type Grade = {
  gradeId: string; examDate?: string; category: 'MID' | 'FINAL'
  listeningScore: number; readingScore: number; totalScore: number
  partBreakdown: Record<'p1' | 'p2' | 'p3' | 'p4' | 'p5' | 'p6' | 'p7s' | 'p7d', number>
}
export type ApiSubmission = {
  assignmentId: string; hasSubmission: boolean; submissionUrl?: string | null; studentNote: string
  lcCorrect?: number | null; rcCorrect?: number | null; demoLcScore?: number | null; demoRcScore?: number | null
  gradeStatus: '' | 'PASS' | 'FAIL' | 'COMPLETED' | 'MISSING'
  teacherComment: string; submittedAt?: string | null; gradedAt?: string | null; version: number
}
export type ApiAcademicRequest = {
  id: string; requestCode: string; enrollmentId: string; requestType: keyof typeof requestTypes
  resumeMode?: string | null; desiredBranchId?: string | null; desiredShift?: string | null
  desiredScheduleDays?: string | null; status: keyof typeof requestStates
  detailNote: string; reason: string; version: number; createdAt: string
}
type Overview = {
  hasEnrollment: boolean; referenceToday: string; enrollmentId: string | null
  student: Omit<StudentProfile, 'learningStatus'> & { learningStatus: keyof typeof learning }
  classInfo: Omit<StudentClassInfo, 'scheduleTime' | 'roomName'> & { timeSlot: string; roomLabel: string } | null
  enrollments: Enrollment[]
  sessions: { sessionId: string; sessionNumber: number; date: string; topic: string; content: string
    activityType: LessonActivityType; sessionStatus: LessonSessionStatus }[]
  attendance: { sessionId: string; sessionNumber: number; date: string; status: TeacherAttendanceStatus | ''; note: string }[]
  assignments: { assignmentId: string; assignmentNumber: number; code: string; richContent: string
    isDemoTest: boolean; dueAt?: string; isClosed: boolean; submission: ApiSubmission }[]
  grades: Grade[]
  academicRequests: ApiAcademicRequest[]
}

function exam(g?: Grade): OfficialExamRecord | null {
  if (!g) return null
  const p = g.partBreakdown
  return {
    id: g.gradeId, examType: g.category === 'MID' ? 'mid' : 'final', examDate: g.examDate ?? '',
    lcScore: g.listeningScore, rcScore: g.readingScore, totalScore: g.totalScore, isConfirmed: true,
    parts: {
      p1: { correct: p.p1, total: 6 }, p2: { correct: p.p2, total: 25 },
      p3: { correct: p.p3, total: 39 }, p4: { correct: p.p4, total: 30 },
      p5: { correct: p.p5, total: 30 }, p6: { correct: p.p6, total: 16 },
      p7s: { correct: p.p7s, total: 29 }, p7d: { correct: p.p7d, total: 25 }, p7t: { correct: 0, total: 0 },
    },
  }
}

export function mapSubmission(studentId: string, s: ApiSubmission): AssignmentSubmission {
  const confirmed = s.gradeStatus === 'PASS' || s.gradeStatus === 'COMPLETED'
  return {
    studentId, assignmentId: s.assignmentId, version: s.version,
    status: confirmed ? 'passed'
      : s.gradeStatus === 'FAIL' ? 'failed' : s.hasSubmission ? 'submitted' : 'todo',
    driveLink: s.submissionUrl ?? undefined, studentAnswerNote: s.studentNote,
    teacherComment: s.teacherComment, teacherFeedback: s.teacherComment,
    submittedAt: s.submittedAt ?? undefined, gradedAt: s.gradedAt ?? undefined,
    isConfirmedByTeacher: confirmed,
    partScores: s.lcCorrect != null && s.rcCorrect != null ? { lc: s.lcCorrect, rc: s.rcCorrect } : undefined,
    demoScores: s.demoLcScore != null && s.demoRcScore != null
      ? { lc: s.demoLcScore, rc: s.demoRcScore, total: s.demoLcScore + s.demoRcScore } : undefined,
  }
}

export function mapAcademicRequest(studentId: string, r: ApiAcademicRequest) {
  return {
    id: r.id, studentId, requestCode: r.requestCode, type: requestTypes[r.requestType],
    requestType: requestTypes[r.requestType], reason: r.reason, content: r.detailNote,
    detailNote: r.detailNote, createdAt: r.createdAt, submittedAt: r.createdAt,
    status: requestStates[r.status],
  }
}

export async function loadPortalOverview(studentId: string): Promise<StudentPortalDataset> {
  if (studentId !== authSessionStore.requireStudentId()) throw new Error('Không có quyền truy cập hồ sơ học viên này.')
  const data = await clientRequest<Overview>('GET', '/students/me/portal-overview')
  if (data.student.id !== studentId || authSessionStore.requireStudentId() !== studentId) {
    throw new Error('Hồ sơ học viên không khớp.')
  }
  const c = data.classInfo
  const sessions = new Map(data.sessions.map(s => [s.sessionId, s]))
  return {
    hasEnrollment: data.hasEnrollment, enrollmentId: data.enrollmentId, referenceToday: data.referenceToday,
    studying: data.enrollments.some(e => e.studying ?? e.academicStatus === 'STUDYING'),
    student: { ...data.student, learningStatus: learning[data.student.learningStatus] },
    classInfo: c && { ...c, teacherName: c.teacherName ?? '', scheduleTime: c.timeSlot, roomName: c.roomLabel },
    enrollments: data.enrollments.map(e => ({
      ...e, id: e.enrollmentId, studentId, enrolledAt: e.registeredAt, status: statuses[e.academicStatus],
    })),
    generalResources: [],
    lessons: data.sessions.map(s => ({
      id: s.sessionId, learningPlanId: s.sessionId, sessionNumber: s.sessionNumber, date: s.date,
      weekIndex: c ? getWeekIndexFromStart(c.startDate, s.date) : 0, type: s.activityType,
      sessionStatus: s.sessionStatus, title: s.topic, lcContent: s.content, rcContent: '', resources: [],
    })),
    attendance: data.attendance.map(a => ({
      ...a, id: a.sessionId, lessonId: a.sessionId, lessonTitle: sessions.get(a.sessionId)?.topic ?? '',
      lessonType: sessions.get(a.sessionId)?.activityType ?? 'class', status: a.status || 'Unmarked',
    })),
    assignments: data.assignments.map(a => ({
      id: a.assignmentId, code: a.code, lessonId: '', sessionNumber: a.assignmentNumber, weekIndex: 0,
      title: a.code, instructions: a.richContent, isClosed: a.isClosed, isUnlocked: true, assignedDate: '',
      dueDate: a.dueAt ?? '', isDemoTest: a.isDemoTest, parts: null, submission: mapSubmission(studentId, a.submission),
      isOverdue: a.submission.gradeStatus === 'MISSING' || !!(a.dueAt && Date.parse(a.dueAt) < Date.now()),
    })),
    examResults: {
      entryScore: data.student.entryScore, goalScore: data.student.goalScore,
      midTerm: exam(data.grades.find(g => g.category === 'MID')),
      finalTerm: exam(data.grades.find(g => g.category === 'FINAL')),
    },
    supportRequests: data.academicRequests.map(r => mapAcademicRequest(studentId, r)),
  }
}
