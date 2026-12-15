import type { AuthenticatedStaffSessionDto, DemoStudentEnrollment } from '@english-center/contracts'

export function getStudentEnrollments(studentId: string): DemoStudentEnrollment[]

export function runWorkflow(session: AuthenticatedStaffSessionDto, method: string, path: string,
  params?: Record<string, unknown>, body?: unknown, token?: string): unknown
