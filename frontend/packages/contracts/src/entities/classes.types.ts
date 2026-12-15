import type { IsoDateString } from '../common/api.types'
/* ============================================================================
 * 1. OPEN CLASS / COURSE OFFERING READ MODEL
 * - Phân biệt rõ Course (Danh mục khóa học) vs Class (Lớp cụ thể mở tại cơ sở)
 * - Không tự suy diễn số chỗ trống nếu thiếu maxStudents hoặc enrolledStudents
 * ============================================================================ */

export const CLASS_RECRUITMENT_STATUSES = [
  'upcoming',
  'open',
  'full',
  'ongoing',
  'completed',
  'cancelled',
] as const

export type ClassRecruitmentStatus = (typeof CLASS_RECRUITMENT_STATUSES)[number]

export interface CenterClassOfferingDto {
  id: string
  classCode: string
  className: string
  courseId: string
  branchId: string
  studyMode: 'Offline' | 'Online'
  classTypeLabel?: string
  startDate: IsoDateString
  startDateDisplay?: string
  endDate?: IsoDateString
  studyDays: string
  startTime: string
  endTime: string
  /** Giảng viên phụ trách nếu đã phân công */
  teacherId?: string
  teacherName?: string
  roomLabel?: string
  /** Sức chứa tối đa và số đã ghi danh chính thức (Enrollment) */
  maxStudents?: number
  enrolledStudents?: number
  /** Hạn đăng ký lớp học */
  registrationDeadline?: IsoDateString
  status: ClassRecruitmentStatus
  isPublishedOnWeb: boolean
}

export function computeRemainingClassSeats(
  cls: Pick<CenterClassOfferingDto, 'maxStudents' | 'enrolledStudents'>,
): number | null {
  if (typeof cls.maxStudents !== 'number' || typeof cls.enrolledStudents !== 'number') {
    return null
  }
  return Math.max(0, cls.maxStudents - cls.enrolledStudents)
}

export function isClassOpenForRegistration(cls: CenterClassOfferingDto): boolean {
  if (cls.status !== 'open' && cls.status !== 'upcoming') {
    return false
  }
  const remaining = computeRemainingClassSeats(cls)
  if (remaining !== null && remaining <= 0) {
    return false
  }
  return true
}
