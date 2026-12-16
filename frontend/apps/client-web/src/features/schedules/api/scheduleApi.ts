import { publicApiClient } from '@/services/api/httpClient'
import { branchApi } from '../../about/api/branchApi.ts'
import { consultationApi } from '../../consultation/api/consultationApi.ts'
import { courseApi } from '../../courses/api/courseApi.ts'
import type {
  PublicScheduleItem,
  ScheduleBranch,
  ScheduleConsultationPayload,
  ScheduleCourse,
  ScheduleFilterParams,
  ScheduleSlotDto,
  ScheduleStatus,
} from '@/features/schedules/types'

interface PublicScheduleApiRecord {
  id: string
  classCode: string
  courseId: string
  courseName: string
  courseSubtitle: string
  branchId: string
  branchName: string
  branchShortLabel: string
  studyMode: 'Offline' | 'Online'
  startDate: string
  scheduleSlotId: string
  scheduleLabel: string
  studyDays: string
  startTime: string
  endTime: string
  roomLabel: string
  capacity: number
  enrolledCount: number
  status: 'upcoming' | 'open' | 'full' | 'ongoing' | 'completed' | 'cancelled'
}

function mapScheduleStatus(status: PublicScheduleApiRecord['status']): ScheduleStatus {
  if (status === 'ongoing' || status === 'completed') return 'started'
  return status
}

function mapSchedule(row: PublicScheduleApiRecord): PublicScheduleItem {
  const [yearPart, monthPart] = (row.startDate || '').split('-')
  return {
    id: row.id,
    courseId: row.courseId,
    branchId: row.branchId,
    classCode: row.classCode,
    classTypeLabel: row.classCode,
    startDate: row.startDate,
    month: Number(monthPart) || 1,
    year: Number(yearPart) || new Date().getFullYear(),
    studyDays: row.studyDays || row.scheduleLabel,
    startTime: row.startTime || '',
    endTime: row.endTime || '',
    studyMode: row.studyMode,
    maxStudents: row.capacity,
    enrolledStudents: row.enrolledCount,
    status: mapScheduleStatus(row.status),
    isPublished: true,
    createdAt: '',
    updatedAt: '',
    courseName: row.courseName,
    courseSubtitle: row.courseSubtitle || '',
    branchName: row.branchName,
    branchShortLabel: row.branchShortLabel || row.branchName,
  }
}

export const scheduleApi = {
  async getScheduleSlots(): Promise<ScheduleSlotDto[]> {
    return publicApiClient.get<ScheduleSlotDto[]>('/public/schedules/references')
  },

  async getBranches(): Promise<ScheduleBranch[]> {
    return branchApi.getPublicBranches({ scope: 'schedule' })
  },

  async getCourses(): Promise<ScheduleCourse[]> {
    return courseApi.getPublicCourses()
  },

  /** Chỉ lịch được công khai (is_published_on_web = true & approval_status = APPROVED) từ DB */
  async getPublicSchedules(params: ScheduleFilterParams): Promise<PublicScheduleItem[]> {
    const rows = await publicApiClient.get<PublicScheduleApiRecord[]>('/public/schedules', {
      branchId: params.branchId || undefined,
      courseId: params.courseId || undefined,
      month: params.month,
      year: params.year,
    })
    return rows.map(mapSchedule)
  },

  async submitConsultation(payload: ScheduleConsultationPayload): Promise<{ message: string }> {
    return consultationApi.submit({
      fullName: payload.fullName,
      phone: payload.phone,
      email: payload.email,
      courseId: payload.courseId,
      courseName: payload.courseName,
      branchId: payload.branchId,
      branchName: payload.branchName,
      note: payload.note,
    })
  },
}
