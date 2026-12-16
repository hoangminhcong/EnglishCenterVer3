import { demoStudentIdentity } from '@english-center/contracts'

export function authFixture() {
  let account
  let current
  const calls = []
  const denied = () => Response.json({ code: 'UNAUTHORIZED', message: 'Sai mật khẩu' }, { status: 401 })
  return {
    calls,
    signIn(id) {
      current = { ...demoStudentIdentity, studentId: id, userId: 'account-' + id,
        portalType: 'CLIENT', accountType: 'STUDENT', role: 'STUDENT' }
    },
    async fetch(url, options) {
      const path = new URL(url).pathname
      const input = JSON.parse(options.body ?? '{}')
      calls.push(path)
      if (path === '/api/v1/auth/logout') {
        current = null
        return Response.json({ message: 'ok' })
      }
      if (path === '/api/v1/auth/register') {
        const { fullName, email, phone, username } = input
        account = { user: { fullName, email, phone, username, studentId: 'new-id', userId: 'new-user',
          accountType: 'STUDENT', portalType: 'CLIENT', role: 'STUDENT' }, password: input.password }
        current = account.user
      } else if (path === '/api/v1/auth/login') {
        if (input.identifier === 'admin@ec.test') {
          return Response.json({ code: 'PORTAL_MISMATCH', message: 'Mở cổng nhân sự để tiếp tục.' }, { status: 403 })
        }
        if (input.password !== account?.password || input.identifier !== account?.user.username) return denied()
        current = account.user
      } else if (path === '/api/v1/auth/me') {
        return current && options.headers.Authorization ? Response.json(current) : denied()
      } else if (path !== '/api/v1/auth/refresh') throw new Error('Unexpected API request ' + path)
      return current ? Response.json({ user: current, accessToken: 'test-access' }) : denied()
    },
  }
}
