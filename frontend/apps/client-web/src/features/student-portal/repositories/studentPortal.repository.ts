import { type StudentTuitionOverviewDto } from '@english-center/contracts'
import { authSessionStore, clientRequest } from '@/features/auth/services/authService'
import {
  loadPortalOverview,
  mapAcademicRequest,
  mapSubmission,
  type ApiAcademicRequest,
  type ApiSubmission,
} from './portalOverview'
import type {
  AssignmentSubmission,
  CourseRequest,
  CreateSupportRequestInput,
  StudentPortalDataset,
  SubmitDemoScoreInput,
  SubmitHomeworkInput,
  SupportRequestRecord,
} from '@/features/student-portal/model/studentPortal.types'

export interface StudentPortalRepository {
  getPortalDataset(studentId: string): Promise<StudentPortalDataset>
  getTuitionOverview(studentId: string): Promise<StudentTuitionOverviewDto>
  submitHomework(studentId: string, input: SubmitHomeworkInput): Promise<AssignmentSubmission>
  submitDemoScore(studentId: string, input: SubmitDemoScoreInput): Promise<AssignmentSubmission>
  createSupportRequest(
    studentId: string,
    input: CreateSupportRequestInput,
  ): Promise<SupportRequestRecord>
}

const requestTypeMap = {
  retake: 'REPEAT',
  hold: 'HOLD',
  resume: 'RETURN',
  transfer: 'CONTINUE',
} as const

function ensureOwnStudent(studentId: string) {
  if (studentId !== authSessionStore.requireStudentId()) {
    throw new Error('Không có quyền thực hiện thao tác cho hồ sơ học viên này.')
  }
}

export const studentPortalRepository: StudentPortalRepository = {
  getPortalDataset: loadPortalOverview,

  async getTuitionOverview(studentId) {
    const portal = await loadPortalOverview(studentId)
    if (!portal.hasEnrollment) {
      throw new Error('Bạn chưa ghi danh khóa học tại trung tâm.')
    }
    const enrollments = portal.enrollments ?? []
    const items = enrollments.map((enr) => ({
      receivableId: enr.id,
      receivableCode: enr.enrollmentCode,
      courseId: enr.courseId,
      courseName: enr.courseName,
      classId: enr.classId,
      classCode: enr.classCode,
      branchName: enr.branchName,
      listedTuitionVnd: enr.agreedTuitionVnd,
      discountAmountVnd: 0,
      totalReceivableVnd: enr.agreedTuitionVnd,
      paidConfirmedVnd: enr.agreedTuitionVnd,
      pendingVerificationVnd: 0,
      remainingVnd: 0,
      dueDate: enr.enrolledAt,
      status: 'Paid' as const,
      receipts: [],
    }))
    const totalReceivableVnd = items.reduce((sum, item) => sum + item.totalReceivableVnd, 0)
    return {
      studentId,
      studentCode: portal.student.studentCode,
      totalReceivableVnd,
      totalPaidConfirmedVnd: totalReceivableVnd,
      totalRemainingVnd: 0,
      items,
    }
  },

  async submitHomework(studentId, input) {
    ensureOwnStudent(studentId)
    const saved = await clientRequest<ApiSubmission>(
      'POST',
      '/assignments/' + encodeURIComponent(input.assignmentId) + '/submissions',
      {
        submissionUrl: input.driveLink.trim() || null,
        studentNote: input.studentAnswerNote?.trim() ?? '',
        lcCorrect: input.lcCorrect ?? null,
        rcCorrect: input.rcCorrect ?? null,
        version: input.version,
      },
    )
    return mapSubmission(studentId, saved)
  },

  async submitDemoScore(studentId, input) {
    ensureOwnStudent(studentId)
    const saved = await clientRequest<ApiSubmission>(
      'POST',
      '/assignments/' + encodeURIComponent(input.assignmentId) + '/submissions',
      {
        demoLcScore: input.lcScore,
        demoRcScore: input.rcScore,
        version: input.version,
      },
    )
    return mapSubmission(studentId, saved)
  },

  async createSupportRequest(studentId, input) {
    ensureOwnStudent(studentId)
    const portal = await loadPortalOverview(studentId)
    const enrollmentId = portal.enrollmentId ?? portal.enrollments?.[0]?.id
    if (!portal.hasEnrollment || !enrollmentId) {
      throw new Error('Bạn chưa ghi danh khóa học tại trung tâm.')
    }
    const saved = await clientRequest<ApiAcademicRequest>('POST', '/support-requests', {
      enrollmentId,
      requestType: requestTypeMap[input.type],
      reason: input.reason.trim(),
      detailNote: input.content.trim(),
    })
    return mapAcademicRequest(studentId, saved)
  },
}

export async function sendCourseRequest(request: CourseRequest): Promise<SupportRequestRecord> {
  const studentId = authSessionStore.requireStudentId()
  const isHold = request.type === 'HOLD'
  const saved = await clientRequest<ApiAcademicRequest>('POST', '/support-requests', {
    enrollmentId: request.enrollmentId,
    requestType: request.type,
    resumeMode: request.type === 'RETURN' ? (request.resumeMode ?? null) : null,
    desiredBranchId: isHold ? null : (request.branchId ?? null),
    desiredShift: isHold ? null : (request.shift ?? null),
    desiredScheduleDays: isHold ? null : (request.dayPattern ?? null),
    reason: request.reason?.trim() ?? '',
    detailNote: request.detailNote?.trim() ?? '',
  })
  return mapAcademicRequest(studentId, saved)
}
