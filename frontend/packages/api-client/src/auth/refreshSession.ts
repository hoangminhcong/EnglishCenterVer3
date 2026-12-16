import type { AuthSessionResponse, PortalType } from '@english-center/contracts'
import { createApiClient } from '../client/createApiClient'

/** Create once per portal. Refresh uses the HttpOnly cookie and never retries itself. */
export function createSessionRefresher(baseUrl: string, portal: PortalType) {
  const client = createApiClient({ baseUrl, credentials: 'include' })
  let pending: Promise<AuthSessionResponse> | undefined

  return function refreshSession(): Promise<AuthSessionResponse> {
    pending ??= client
      .post<AuthSessionResponse>('/auth/refresh', undefined, { 'X-Portal': portal })
      .finally(() => { pending = undefined })
    return pending
  }
}
