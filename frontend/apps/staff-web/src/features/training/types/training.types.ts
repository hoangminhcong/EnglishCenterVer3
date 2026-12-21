export type ActualClassStatus = 'ongoing' | 'upcoming' | 'completed' | 'open' | 'full' | 'cancelled'

export type ProgressCommitment = 'VALID' | 'AT_RISK' | 'LOST' | 'UNDETERMINED'

export interface TeacherClassProgress {
  summary: {
    classId: string
    scheduleDays: string
    timeSlot: string
    completedSessions: number
    totalSessions: number
    assignmentCount: number
    passingScore: number | null
  }
  students: {
    enrollmentId: string
    fullName: string
    email: string
    commitmentStatus: ProgressCommitment
    passedAssignments: number
    missingAssignments: number
    attendedSessions: number
    absentSessions: number
    midScore: number | null
    finalScore: number | null
  }[]
  studentsToWatch: number
}

export interface ActualTrainingClassRecord {
  id: string
  classCode: string
  courseId: string
  courseName: string
  branchId: string
  branchName: string
  studyMode: 'Offline' | 'Online'
  classId: string
  teacherId: string | null
  teacherName: string | null
  teacherCode: string | null
  scheduleId: string
  scheduleLabel: string
  applicationId: string | null
  requestStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null
  conflictClassCode: string | null
  conflictDate: string | null
  canApply: boolean
  canApprove: boolean
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED'
  recruitmentStatus: 'OPEN' | 'CLOSED'
  teachingStatus: 'UPCOMING' | 'TEACHING' | 'COMPLETED'
  isPublished: boolean
  version: number
  roomLabel: string
  scheduleDays: string
  timeSlot: string
  startDate: string
  endDate: string | null
  completedSessions: number
  totalSessions: number
  enrolledCount: number
  capacity: number
  attendanceCount: number
  attendanceRatePercent: number
  homeworkCompletionPercent: number
  status: ActualClassStatus
}

export type PublicScheduleStatus = ActualClassStatus

export interface PublicOpeningScheduleRecord {
  id: string
  classCode: string
  courseId: string
  courseName: string
  branchId: string
  branchName: string
  studyMode: 'Offline' | 'Online'
  classTypeLabel: string
  studyDays: string
  timeSlot: string
  startDate: string
  enrolledCount: number
  capacity: number
  status: PublicScheduleStatus
  isPublished: boolean
}
