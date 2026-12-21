import { createApiClient, type QueryParams } from '@english-center/api-client'
import { staffRequest } from '@/features/auth/services/authService'
import type { Row } from '@/services/api/workflowData'
import type { ActualTrainingClassRecord, PublicOpeningScheduleRecord, TeacherClassProgress } from '../types/training.types'

const website = createApiClient({
  baseUrl: import.meta.env?.VITE_API_BASE_URL || '/api/v1',
  credentials: 'omit',
})
const get = <T>(path: string, params?: QueryParams) =>
  staffRequest<T>('GET', path, undefined, { params })
const academicBase = '/staff/academic'
const academic = academicBase + '/classes'
const sessions = (course: string) => academicBase + '/courses/' + encodeURIComponent(course) + '/sessions'
export type TrainingPage = {
  items: Row[]
  total: number
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
}

export function classOffering(item: ActualTrainingClassRecord) {
  const [startTime, endTime] = item.timeSlot.split('–')
  return {
    ...item,
    className: item.courseName,
    studyDays: item.scheduleDays,
    startTime,
    endTime,
    endDate: item.endDate ?? undefined,
    teacherId: item.teacherId ?? undefined,
    teacherName: item.teacherName ?? undefined,
    maxStudents: item.capacity,
    enrolledStudents: item.enrolledCount,
    isPublishedOnWeb: item.isPublished,
  }
}

export const trainingApi = {
  branches: () => website.get<{ id: string; name: string; shortLabel: string }[]>('/public/branches'),
  slots: () => website.get<{ scheduleId: string; label: string; studyDays: string; startTime: string }[]>('/public/schedules/references'),
  listActualClasses: (params?: QueryParams) =>
    get<ActualTrainingClassRecord[]>('/staff/training/classes', params),
  listPublicSchedules: () => get<PublicOpeningScheduleRecord[]>('/staff/training/public-schedules'),
  listAllCenterClasses: () => get<ActualTrainingClassRecord[]>('/staff/training/center-classes'),
  academicClasses: (params: QueryParams) => get<ActualTrainingClassRecord[]>(academic, params),
  createClass: (body: Row) => staffRequest<ActualTrainingClassRecord>('POST', academic, body),
  approve: (id: string, version: number, applicationId: string | null) =>
    staffRequest<ActualTrainingClassRecord>('POST', academic + '/' + encodeURIComponent(id) + '/approve', {
      version, applicationId,
    }),
  syllabus: (courseId: string) => get<{ sessions: Row[] }>('/staff/academic/course-syllabi', { courseId }),
  createLesson: (course: string, body: Row) => staffRequest<Row>('POST', sessions(course), body),
  updateLesson: (course: string, id: string, body: Row) =>
    staffRequest<Row>('PATCH', sessions(course) + '/' + encodeURIComponent(id), body),
  academicStudents: (params: QueryParams) => get<TrainingPage>(academicBase + '/students', params),
  placementQueue: (params: QueryParams) => get<TrainingPage>(academicBase + '/placement-queue', params),
  updateQueueCommitment: (queueId: string, body: Row) =>
    staffRequest<Row>('PATCH', academicBase + '/placement-queue/' + encodeURIComponent(queueId) + '/commitment', body),
  resolveHoldRequest: (requestId: string, body: Row) =>
    staffRequest<Row>('POST', academicBase + '/student-requests/' + encodeURIComponent(requestId) + '/status', body),
  previewPlacement: (body: Row) => staffRequest<Row>('POST', academicBase + '/placement-preview', body),
  confirmPlacement: (body: Row, key: string) =>
    staffRequest<Row>('POST', academicBase + '/placement-confirm', body, {
      headers: { 'Idempotency-Key': key },
    }),
  transferClass: (body: Row) => staffRequest<Row>('POST', academicBase + '/class-transfers', body),
  teacherDashboard: (today: string) =>
    get<{ todaySessions: Row[]; activeClasses: ActualTrainingClassRecord[] }>('/staff/teacher/dashboard', { today }),
  assignedClasses: (teachingStatus: string, q?: string) =>
    get<{ items: ActualTrainingClassRecord[] }>('/staff/teacher/classes', {
      teachingStatus: teachingStatus || undefined,
      q: q || undefined,
    }),
  classProgress: (classId: string) =>
    get<TeacherClassProgress>('/staff/teacher/class-progress', { classId }),
  teachingPlans: (params: QueryParams) => get<{ items: Row[] }>('/staff/teacher/teaching-plans', params),
  schedule: (params: QueryParams) => get<{ sessions: Row[]; classes: ActualTrainingClassRecord[] }>(
    '/staff/teacher/schedule', params,
  ),
  apply: (classId: string) =>
    staffRequest<Row>('POST', '/staff/teacher/teaching-requests', { classId }),
  attendance: (sessionId: string) =>
    get<{ entries: Row[] }>('/staff/teacher/attendance/' + encodeURIComponent(sessionId)),
  saveAttendance: (body: Row) => staffRequest<Row>('POST', '/staff/teacher/attendance', body),
  assignments: (classId: string, assignmentId?: string) =>
    get<{ assignments: Row[]; studentCount: number; roster: Row[] }>('/staff/teacher/assignments', {
      classId,
      assignmentId: assignmentId || undefined,
    }),
  createAssignment: (body: Row) => staffRequest<Row>('POST', '/staff/teacher/assignments', body),
  updateAssignment: (assignmentId: string, body: Row) =>
    staffRequest<Row>('PUT', '/staff/teacher/assignments/' + encodeURIComponent(assignmentId), body),
  gradeSubmission: (assignmentId: string, enrollmentId: string, body: Row) =>
    staffRequest<Row>(
      'PUT',
      '/staff/teacher/assignments/' + encodeURIComponent(assignmentId) + '/grades/' + encodeURIComponent(enrollmentId),
      body,
    ),
  grades: (classId: string, category: 'MID' | 'FINAL') =>
    get<{ rows: Row[] }>('/staff/teacher/grades', { classId, category }),
  createGrades: (body: Row) => staffRequest<Row>('POST', '/staff/teacher/grades', body),
  updateGrade: (gradeId: string, body: Row) =>
    staffRequest<Row>('PUT', '/staff/teacher/grades/' + encodeURIComponent(gradeId), body),
}
