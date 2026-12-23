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

  function accept(data: AuthSessionResponse, started: number) {
    if (epoch !== started) throw new Error('Phiên đã thay đổi.')
    if (data.user.portalType !== portal || (!data.accessToken && !data.user.mustChangePassword)) {
      throw new Error('Phiên đăng nhập không hợp lệ.')
    }
    if (owner && owner !== data.user.userId) {
      clear()
      expired()
      throw new Error('Tài khoản đã thay đổi. Vui lòng tải lại trang.')
    }
    owner = data.user.userId
    access = data.user.mustChangePassword ? '' : data.accessToken
    return data.user
  }

  function refresh(): Promise<User> {
    if (refreshing) return refreshing
    const started = epoch
    const run = async () => {
      if (started !== epoch) throw new Error('Phiên đã thay đổi.')
      return accept(await renew(), started)
    }
    const locks = globalThis.navigator?.locks
    const next = (locks ? locks.request('ec-refresh-' + portal, run) : run())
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
    if (!access) await refresh()
    const started = epoch
    const token = access
    const send = () => http.request<T>(method, path, {
      body, params: options?.params, keepalive: options?.keepalive, headers: { ...options?.headers, Authorization: 'Bearer ' + access },
    })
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
    const result = await http.post<AuthSessionResponse>(path, body)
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
    async current(): Promise<User | null> {
      try {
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
      await http.post<Message>('/auth/logout', undefined, { 'X-Portal': portal })
    },
    changePassword: (currentPassword: string, newPassword: string) =>
      authorized<Message>('POST', '/auth/change-password', { currentPassword, newPassword }),
    forgot: (email: string) => http.post<Message>('/auth/forgot-password', { email: email.trim() }),
    reset: (token: string, newPassword: string) =>
      http.post<Message>('/auth/reset-password', { token, newPassword }),
    authorized,
  }
}
