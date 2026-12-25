import type { AuthSessionResponse, PortalType } from '@english-center/contracts'
import { createApiClient, type HttpMethod, type RequestOptions } from '../client/createApiClient'
import { ApiClientError } from '../errors/apiError'
import { createSessionRefresher } from './refreshSession'

type User = AuthSessionResponse['user']
type Message = { message: string }

export function isWrongPortal(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 403
    && (error.details as { code?: string } | undefined)?.code === 'PORTAL_MISMATCH'
}

/** Tokens stay in memory. Only the browser can read or send the refresh cookie. */
export function createPortalAuth(baseUrl: string, portal: PortalType, expired: () => void) {
  const http = createApiClient({ baseUrl, credentials: 'include' })
  const renew = createSessionRefresher(baseUrl, portal)
  let access = ''
  let owner = ''
  let epoch = 0
  let refreshing: Promise<User> | undefined

  function clear() {
    access = ''
    owner = ''
    epoch++
    refreshing = undefined
  }

  function accept(data: AuthSessionResponse, started: number, synchronize = false) {
    if (epoch !== started) throw new Error('Phiên đã thay đổi.')
    if (data.user.portalType !== portal || (!data.accessToken && !data.user.mustChangePassword)) {
      throw new Error('Phiên đăng nhập không hợp lệ.')
    }
    if (owner && owner !== data.user.userId) {
      clear()
      // Only an explicit session check may adopt a different cookie owner.
      // A 401 from an old tab must never replay a mutation as the new account.
      if (!synchronize) {
        expired()
        throw new Error('Tài khoản đã thay đổi. Vui lòng đăng nhập lại.')
      }
    }
    owner = data.user.userId
    access = data.user.mustChangePassword ? '' : data.accessToken
    return data.user
  }

  function withCookieLock<T>(run: () => Promise<T>): Promise<T> {
    const locks = globalThis.navigator?.locks
    return locks ? locks.request('ec-refresh-' + portal, run) : run()
  }

  function refresh(synchronize = false): Promise<User> {
    if (refreshing) return refreshing
    const started = epoch
    const run = async () => {
      if (started !== epoch) throw new Error('Phiên đã thay đổi.')
      return accept(await renew(), started, synchronize)
    }
    const next = withCookieLock(run)
      .catch((error: unknown) => {
        if (started === epoch && error instanceof ApiClientError && error.status === 401) {
          clear()
          expired()
        }
        throw error
      }).finally(() => { if (refreshing === next) refreshing = undefined })
    refreshing = next
    return next
  }

  async function authorized<T>(method: HttpMethod, path: string, body?: unknown,
    options?: Pick<RequestOptions, 'params' | 'headers' | 'keepalive'>): Promise<T> {
    const started = epoch
    if (!access) await refresh()
    const token = access
    const send = async () => {
      if (started !== epoch) throw new Error('Phiên đã thay đổi.')
      const result = await http.request<T>(method, path, {
        body, params: options?.params, keepalive: options?.keepalive, headers: { ...options?.headers, Authorization: 'Bearer ' + access },
      })
      if (started !== epoch) throw new Error('Phiên đã thay đổi.')
      return result
    }
    try {
      return await send()
    } catch (error) {
      if (started !== epoch || !(error instanceof ApiClientError) || error.status !== 401) throw error
      if (access === token) await refresh()
      if (started !== epoch) throw error
      return send()
    }
  }

  async function open(path: string, body: unknown) {
    clear()
    const started = epoch
    const result = await withCookieLock(() => http.post<AuthSessionResponse>(path, body))
    return accept(result, started)
  }

  return {
    login: (identifier: string, password: string, rememberMe = false) =>
      open('/auth/login', { identifier: identifier.trim(), password, portal, rememberMe }),
    async register(data: { fullName: string; email: string; phone: string; username: string; password: string }): Promise<
      { verificationRequired: true; message: string } | { verificationRequired: false; user: User }
    > {
      clear()
      const started = epoch
      const result = await http.post<AuthSessionResponse | { verificationRequired: true; message: string }>(
        '/auth/register',
        data,
      )
      if ('verificationRequired' in result && result.verificationRequired) {
        return { verificationRequired: true, message: result.message }
      }
      return { verificationRequired: false, user: accept(result as AuthSessionResponse, started) }
    },
    verifyRegistration: (token: string) => open('/auth/verify-registration', { token }),
    firstPassword: (identifier: string, temporaryPassword: string, newPassword: string) =>
      open('/auth/first-login-password', { identifier, temporaryPassword, newPassword }),
    async current(synchronize = false): Promise<User | null> {
      try {
        // /auth/me sees this tab's JWT. Only a refresh sees a new HttpOnly cookie.
        if (synchronize) return await refresh(true)
        return access ? await authorized<User>('GET', '/auth/me') : await refresh()
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) return null
        throw error
      }
    },
    async logout() {
      const pending = refreshing
      clear()
      await pending?.catch(() => undefined)
      await withCookieLock(() => http.post<Message>('/auth/logout', undefined, { 'X-Portal': portal }))
    },
    changePassword: (currentPassword: string, newPassword: string) =>
      authorized<Message>('POST', '/auth/change-password', { currentPassword, newPassword }),
    forgot: (email: string) => http.post<Message>('/auth/forgot-password', { email: email.trim() }),
    reset: (token: string, newPassword: string) =>
      http.post<Message>('/auth/reset-password', { token, newPassword }),
    authorized,
  }
}
