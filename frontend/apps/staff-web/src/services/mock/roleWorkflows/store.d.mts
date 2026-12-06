import type { AuthenticatedStaffSessionDto } from '@english-center/contracts'

export function runWorkflow(session: AuthenticatedStaffSessionDto, method: string, path: string,
  params?: Record<string, unknown>, body?: unknown, token?: string): unknown
