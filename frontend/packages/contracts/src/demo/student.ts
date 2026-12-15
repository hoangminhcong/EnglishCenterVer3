import type { StudentEnrollmentRecordDto } from '../operations/operations.types'

export const DEMO_STUDENT_ACCOUNTS_KEY = 'ec_client_local_accounts_v1'
export const DEMO_STUDENT_SUPERVISION_KEY = 'ec_staff_student_supervision_accounts_v6'
export const DEMO_ENROLLMENTS_PREFIX = 'ec_client_enrollments_v1_'

export interface DemoStudentEnrollment extends StudentEnrollmentRecordDto {
  status: 'active' | 'hold' | 'completed'
  studentCode: string
  teacherName: string
  roomName: string
  schedule: string
  startDate: string
  totalSessions: number
  entryScore: number | null
  goalScore: number
}

export const demoStudentIdentity = {
  id: 'stu-hv-001',
  username: 'hocvien.demo',
  fullName: 'Đỗ Minh Quân',
  email: 'hocvien@ec.test',
  phone: '0900000001',
  createdAt: '2026-01-01',
}

export type DemoStudentIdentity = typeof demoStudentIdentity
