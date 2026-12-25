import { authFixture } from './auth-api-fixture.mjs'
import assert from 'node:assert/strict'
import { after, afterEach, beforeEach, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Window } from 'happy-dom'

const browser = new Window({ url: 'http://localhost:5173/' })
for (const key of [
  'window', 'document', 'localStorage', 'sessionStorage', 'navigator',
  'HTMLElement', 'HTMLInputElement', 'HTMLFormElement', 'Element', 'Node',
  'Event', 'FormData', 'requestAnimationFrame', 'cancelAnimationFrame',
]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const { act, createElement, StrictMode } = await import('react')
const { createRoot } = await import('react-dom/client')
const { createMemoryRouter, RouterProvider } = await import('react-router-dom')
const { QueryClientProvider } = await import('@tanstack/react-query')
const { queryClient } = await import('../src/services/api/queryClient.ts')
queryClient.setDefaultOptions({ queries: { gcTime: Infinity, staleTime: 60_000, retry: false } })
const { StudentExamResultsPage } = await import('../src/features/student-portal/pages/StudentExamResultsPage.tsx')
const { RequireStudent } = await import('../src/app/router/RequireStudent.tsx')
const { default: UserAccountDropdown } = await import('../src/features/auth/components/UserAccountDropdown.tsx')
const { AuthPage } = await import('../src/features/auth/pages/AuthPage.tsx')
const { VerifyEmailPage } = await import('../src/features/auth/pages/VerifyEmailPage.tsx')
const { ResetPasswordPage } = await import('../src/features/auth/pages/ResetPasswordPage.tsx')
const { ForgotPasswordPage } = await import('../src/features/auth/pages/ForgotPasswordPage.tsx')
const { authService, authSessionStore } = await import('../src/features/auth/services/authService.ts')
const { consultationApi } = await import('../src/features/consultation/api/consultationApi.ts')

let root
let router

let api
const originalFetch = globalThis.fetch
beforeEach(() => {
  api = authFixture()
  globalThis.fetch = api.fetch
  browser.localStorage.clear()
  browser.sessionStorage.clear()
  document.body.innerHTML = '<div id="test-root"></div>'
  root = createRoot(document.getElementById('test-root'))
})

afterEach(async () => {
  await act(async () => root.unmount())
  router.dispose()
  globalThis.fetch = api.fetch
  await authService.logout()
  globalThis.fetch = originalFetch
  queryClient.clear()
})

after(() => browser.happyDOM.close())

async function openForm(path) {
  router = createMemoryRouter([
    { path: '/login', element: createElement(AuthPage) },
    { path: '/forgot-password', element: createElement(ForgotPasswordPage) },
    { path: '/reset-password', element: createElement(ResetPasswordPage) },
    { path: '/verify-email', element: createElement(VerifyEmailPage) },
    { path: '/register', element: createElement(AuthPage, { defaultTab: 'register' }) },
    { element: createElement(RequireStudent), children: [
      { path: '/test-online/*', element: createElement(UserAccountDropdown) },
      { path: '/test-history/*', element: createElement(UserAccountDropdown) },
    ] },
    { element: createElement(RequireStudent, { course: true }), children: [
      { path: '/student/grades', element: createElement(StudentExamResultsPage) },
      { path: '/student/*', element: createElement(UserAccountDropdown) },
    ] },
  ], { initialEntries: [path] })
  await act(async () => {
    root.render(createElement(StrictMode, null,
      createElement(QueryClientProvider, { client: queryClient }, createElement(RouterProvider, { router }))))
  })
}

async function fill(fields) {
  await act(async () => {
    for (const [id, value] of Object.entries(fields)) {
      const input = document.getElementById(id)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
}

async function submit(id) {
  await act(async () => {
    document.getElementById(id).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await delay(0)
  })
}

async function waitFor(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (check()) return
    await act(async () => { await delay(20) })
  }
  assert.ok(check(), 'Expected form result within two seconds')
}

const registration = {
  'reg-fullname': 'Học Viên Kiểm Thử',
  'reg-username': 'test.auth.form',
  'reg-email': 'auth-form@example.com',
  'reg-phone': '0987654321',
  'reg-password': 'Password123',
  'reg-confirm-password': 'Password123',
}

test('empty forms stay on the page and never call the service, including after route changes', async (t) => {
  const login = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected request') })
  const register = t.mock.method(authService, 'register')
  await openForm('/login')
  await submit('loginForm')
  assert.equal(document.querySelectorAll('.just-validate-error-label').length, 2)
  await act(async () => { await router.navigate('/register') })
  await submit('registerForm')
  assert.equal(document.querySelectorAll('.just-validate-error-label').length, 6)
  await act(async () => { await router.navigate('/login') })
  await submit('loginForm')
  assert.equal(document.querySelectorAll('.just-validate-error-label').length, 2)
  assert.equal(login.mock.callCount(), 0)
  assert.equal(register.mock.callCount(), 0)
})

test('registration validates all fields and rechecks confirmation against the latest password', async (t) => {
  const register = t.mock.method(authService, 'register', async () => ({ success: true, message: 'Created' }))
  await openForm('/register')
  await fill({
    'reg-fullname': ' ', 'reg-username': 'a', 'reg-email': 'wrong',
    'reg-phone': '123', 'reg-password': 'short', 'reg-confirm-password': 'different',
  })
  await submit('registerForm')
  assert.equal(document.querySelectorAll('.just-validate-error-label').length, 6)
  await fill(registration)
  await fill({ 'reg-password': 'Changed123' })
  await submit('registerForm')
  assert.match(document.body.textContent, /Mật khẩu xác nhận không khớp/)
  assert.equal(register.mock.callCount(), 0)
  await fill({ 'reg-confirm-password': 'Changed123' })
  await submit('registerForm')
  assert.equal(register.mock.callCount(), 1)
  assert.equal(register.mock.calls[0].arguments[0].password, 'Changed123')
  assert.equal(router.state.location.pathname, '/login')
  assert.equal(document.getElementById('login-identifier').value, 'test.auth.form')
})

test('login sends current values and rememberMe once while a request is pending', async (t) => {
  let finishLogin
  const login = t.mock.method(authService, 'login', () => new Promise((resolve) => { finishLogin = resolve }))
  await openForm('/login')
  await fill({ 'login-identifier': 'old', 'login-password': 'oldpass' })
  await fill({ 'login-identifier': 'latest', 'login-password': 'Latest123' })
  await act(async () => document.querySelector('[name="rememberMe"]').click())
  await submit('loginForm')
  await submit('loginForm')
  assert.equal(login.mock.callCount(), 1)
  assert.deepEqual(login.mock.calls[0].arguments[0], {
    identifier: 'latest', password: 'Latest123', rememberMe: false,
  })
  await act(async () => {
    api.setEnrolled(true)
    api.signIn()
    await authService.restoreSession()
    finishLogin({ outcome: 'SUCCESS' })
  })
  await waitFor(() => router.state.location.pathname === '/student/dashboard')
  await act(async () => document.querySelector('[aria-haspopup="menu"]').click())
  assert.match(document.body.textContent, /Khóa học của tôi/)
})

test('registration displays validation errors and allows retry after a rejected request', async (t) => {
  let calls = 0
  t.mock.method(authService, 'register', async () => {
    if (++calls === 1) throw new Error('Email đã được sử dụng.')
    return { success: true, message: 'Created' }
  })
  await openForm('/register')
  await fill(registration)
  await submit('registerForm')
  assert.match(document.body.textContent, /Email đã được sử dụng/)
  assert.equal(document.querySelector('button[type="submit"]').disabled, false)
  await submit('registerForm')
  assert.equal(calls, 2)
  assert.equal(router.state.location.pathname, '/login')
})

test('staff credentials show the staff portal notice and clear the password', async () => {
  await openForm('/login')
  await fill({ 'login-identifier': 'admin@ec.test', 'login-password': 'Staff123' })
  await submit('loginForm')
  assert.equal(router.state.location.pathname, '/login')
  assert.deepEqual(api.calls, ['/api/v1/auth/login'])
  assert.match(document.body.textContent, /Mở cổng nhân sự để tiếp tục/)
  assert.equal(document.getElementById('login-password').value, '')
})

test('register opens a session, login checks credentials and logout prevents restoration', async () => {
  await openForm('/register')
  await fill(registration)
  await submit('registerForm')
  await waitFor(() => router.state.location.pathname === '/test-online')
  assert.equal(authSessionStore.getCurrentUser().username, 'test.auth.form')
  await act(async () => { await authService.logout(); await router.navigate('/login') })
  await fill({ 'login-identifier': 'test.auth.form', 'login-password': 'Wrong123' })
  await submit('loginForm')
  await waitFor(() => !document.querySelector('button[type="submit"]').disabled)
  assert.equal(router.state.location.pathname, '/login')
  assert.equal(authSessionStore.getCurrentUser(), null)
  await fill({ 'login-password': 'Password123' })
  await submit('loginForm')
  await waitFor(() => router.state.location.pathname === '/test-online')
  assert.equal(authSessionStore.getCurrentUser().username, 'test.auth.form')
  const id = authSessionStore.getCurrentUser().id
  assert.ok(id)
  await act(async () => { await authService.restoreSession() })
  assert.equal(authSessionStore.getCurrentUser().id, id)
  await act(async () => { await authService.logout(); await authService.restoreSession() })
  assert.equal(authSessionStore.getCurrentUser(), null)
  assert.ok(api.calls.includes('/api/v1/auth/logout'))
  assert.equal(api.calls.at(-1), '/api/v1/auth/refresh')
})

test('all four academic requests stay disabled until the current class has an official Final Test', async () => {
  api.signIn()
  api.setEnrolled(true)
  await authService.restoreSession()
  await openForm('/student/grades')
  const buttons = () => Array.from(document.querySelectorAll('.sc-services button'))
  await waitFor(() => buttons().length === 4)
  assert.ok(buttons().every(b => b.disabled))
  assert.match(document.getElementById('request-lock').textContent, /Final Test/)
  await act(async () => buttons().forEach(b => b.click()))
  assert.equal(document.querySelector('dialog'), null)
  const grade = {
    gradeId: 'g1', category: 'MID', totalScore: 20, listeningScore: 10, readingScore: 10,
    partBreakdown: { p1: 1, p2: 1, p3: 1, p4: 1, p5: 1, p6: 1, p7s: 1, p7d: 1 },
  }
  async function showGrades(grades) {
    api.setGrades(grades)
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ['student-portal'] }) })
  }
  await showGrades([grade])
  await waitFor(() => document.querySelectorAll('.sc-grade-empty').length === 1)
  assert.ok(buttons().every(b => b.disabled))
  await showGrades([grade, { ...grade, gradeId: 'g2', category: 'FINAL' }])
  await waitFor(() => buttons().length === 4 && buttons().every(b => !b.disabled))
  assert.equal(document.getElementById('request-lock'), null)
  await act(async () => buttons()[1].click())
  assert.match(document.querySelector('dialog').textContent, /bảo lưu/)
  await showGrades([])
  await waitFor(() => !document.querySelector('dialog'))
  assert.ok(buttons().every(b => b.disabled))
})

test('consultation, account, confirmed registration and cancellation grant distinct access', async () => {
  const lead = await consultationApi.submit({
    fullName: registration['reg-fullname'], phone: registration['reg-phone'],
    courseName: 'TOEIC Nền tảng',
  })
  assert.equal(lead.leadId, 'web-lead')
  assert.equal(localStorage.getItem('ec_client_sample_consultations'), null)
  assert.equal(authSessionStore.getCurrentUser(), null)
  await openForm('/test-online/toeic-test-01-2026?part=1')
  assert.equal(router.state.location.pathname, '/login')
  assert.equal(router.state.location.state.from, '/test-online/toeic-test-01-2026?part=1')
  await act(async () => document.querySelector('a[href="/register"]').click())
  await fill(registration)
  await submit('registerForm')
  await waitFor(() => router.state.location.pathname === '/test-online/toeic-test-01-2026')
  assert.equal(router.state.location.search, '?part=1')
  const user = authSessionStore.getCurrentUser()
  await act(async () => { await router.navigate('/test-history') })
  assert.equal(router.state.location.pathname, '/test-history')
  for (const path of ['/student/dashboard', '/student/vocabulary/lesson', '/student/assignments']) {
    await act(async () => { await router.navigate(path) })
    await waitFor(() => router.state.location.pathname === '/test-online')
  }
  await act(async () => document.querySelector('[aria-haspopup="menu"]').click())
  assert.match(document.body.textContent, /Lịch sử bài làm/)
  assert.doesNotMatch(document.body.textContent, /Khóa học của tôi/)

  await act(async () => document.querySelector('[aria-haspopup="menu"]').click())
  api.setEnrolled(true)
  await act(async () => document.querySelector('[aria-haspopup="menu"]').click())
  await waitFor(() => document.body.textContent.includes('Khóa học của tôi'))
  assert.equal(queryClient.getQueryData(['student-portal', 'dataset', user.id]).classInfo.classCode, 'FD-01')
  await act(async () => { await router.navigate('/student/dashboard') })
  assert.equal(router.state.location.pathname, '/student/dashboard')
  api.setEnrolled(false)
  await act(async () => { await queryClient.resetQueries({ queryKey: ['student-portal'] }) })
  await waitFor(() => router.state.location.pathname === '/test-online')
  await act(async () => { await authService.logout() })
  assert.equal(router.state.location.pathname, '/login')
})

test('pending registration only shows the inbox hint and never offers password recovery', async (t) => {
  const address = registration['reg-email']
  const network = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/v1/auth/register')
    assert.equal(options.method, 'POST')
    assert.equal(JSON.parse(options.body).email, address)
    return Response.json({ verificationRequired: true, message: 'Server confirmation message' }, { status: 202 })
  })
  await openForm('/register')
  await fill(registration)
  await submit('registerForm')
  await waitFor(() => document.querySelector('[role="status"]'))
  const notice = document.querySelector('[role="status"]')
  assert.equal(notice.textContent, 'Kiểm tra hộp thư ' + address + ' và mục Thư rác.')
  assert.equal(notice.querySelector('a,button'), null)
  assert.equal(authSessionStore.getCurrentUser(), null)
  assert.equal(document.getElementById('reg-password').value, '')
  assert.equal(network.mock.callCount(), 1)
})

test('forgot password displays missing account and SMTP errors before a successful retry', async (t) => {
  const address = registration['reg-email']
  const replies = [
    Response.json({ code: 'ACCOUNT_NOT_FOUND', message: 'Tài khoản chưa tồn tại.' }, { status: 404 }),
    Response.json({ code: 'MAIL_UNAVAILABLE', message: 'Chưa gửi được email.' }, { status: 503 }),
    Response.json({ message: 'Đã gửi liên kết đặt lại mật khẩu.' }),
  ]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/v1/auth/forgot-password')
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), { email: address })
    return replies.shift()
  })
  await openForm('/forgot-password')
  await fill({ 'forgot-email': address })
  for (const error of ['Tài khoản chưa tồn tại.', 'Chưa gửi được email.']) {
    await submit('forgotForm')
    await waitFor(() => document.body.textContent.includes(error))
    assert.equal(document.querySelector('[role="status"]'), null)
    assert.equal(document.getElementById('forgot-email').disabled, false)
  }
  await submit('forgotForm')
  await waitFor(() => document.querySelector('[role="status"]'))
  assert.ok(document.body.textContent.includes(address))
  assert.match(document.body.textContent, /Đã gửi liên kết đặt lại mật khẩu/)
  assert.equal(authSessionStore.getCurrentUser(), null)
})

test('reset link submits the token and confirmed password and returns to login', async (t) => {
  const token = 'one-time-reset-link'
  const newPassword = 'MyNewPassword!321'
  const resetRequests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (new URL(url).pathname !== '/api/v1/auth/reset-password') return api.fetch(url, options)
    assert.equal(options.method, 'POST')
    resetRequests.push(JSON.parse(options.body))
    return Response.json({ message: 'Mật khẩu đã được đặt lại.' })
  })
  await openForm('/reset-password?token=' + token)
  await fill({ 'reset-new-password': newPassword, 'reset-confirm-password': newPassword })
  await act(async () => {
    document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  await waitFor(() => document.body.textContent.includes('Mật khẩu đã được đặt lại.'))
  assert.deepEqual(resetRequests, [{ token, newPassword }])
  assert.ok(document.querySelector('a[href="/login"]'))
  assert.equal(authSessionStore.getCurrentUser(), null)
})

test('login by unknown email shows the registration instruction from the client API', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/v1/auth/login')
    assert.equal(JSON.parse(options.body).portal, 'CLIENT')
    return Response.json({ code: 'ACCOUNT_NOT_FOUND', message: 'Tài khoản chưa tồn tại. Vui lòng đăng ký.' }, { status: 401 })
  })
  await openForm('/login')
  await fill({ 'login-identifier': registration['reg-email'], 'login-password': 'Password123' })
  await submit('loginForm')
  await waitFor(() => document.body.textContent.includes('Tài khoản chưa tồn tại'))
  assert.equal(authSessionStore.getCurrentUser(), null)
})

test('opening the activation link once signs the student in and shows the linked courses', async (t) => {
  let verifications = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (new URL(url).pathname !== '/api/v1/auth/verify-registration') return api.fetch(url, options)
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), { token: 'activation-test-token' })
    verifications++
    api.signIn()
    api.setEnrolled(true)
    return api.fetch(new URL('/api/v1/auth/refresh', url), { headers: {} })
  })
  await openForm('/verify-email?token=activation-test-token')
  await waitFor(() => router.state.location.pathname === '/student/dashboard')
  await waitFor(() => document.querySelector('[aria-haspopup="menu"]'))
  await act(async () => document.querySelector('[aria-haspopup="menu"]').click())
  assert.match(document.body.textContent, /Khóa học của tôi/)
  assert.equal(verifications, 1)
})

test('returnUrl skips a staff route and from cannot open courses without enrollment', async () => {
  api.signIn()
  await authService.restoreSession()
  await openForm('/login?returnUrl=%2Faccounting%2Fpayroll')
  await waitFor(() => router.state.location.pathname === '/test-online')
  const paths = []
  const unsubscribe = router.subscribe(state => paths.push(state.location.pathname))
  await act(async () => { await router.navigate('/login', { state: { from: '/student/dashboard' } }) })
  await waitFor(() => router.state.location.pathname === '/test-online')
  assert.ok(!paths.includes('/student/dashboard'))
  unsubscribe()
  await act(async () => { await router.navigate('/login?returnUrl=%2Ftest-history%3Fpage%3D2') })
  await waitFor(() => router.state.location.pathname === '/test-history')
  assert.equal(router.state.location.search, '?page=2')
})

test('changing students abandons private URLs and a new login checks attempt ownership', async t => {
  const { attemptApi } = await import('../src/features/test-online/api/attemptApi.ts')
  const attempt = t.mock.method(attemptApi, 'getAttemptById', async () => ({ studentId: 'student-a' }))
  api.signIn('student-a')
  await authService.restoreSession()
  await openForm('/test-online/attempt/private')
  assert.equal(router.state.location.pathname, '/test-online/attempt/private')
  api.signIn('student-b')
  api.setEnrolled(true)
  await act(async () => { await authService.restoreSession(true) })
  await waitFor(() => router.state.location.pathname === '/student/dashboard')
  await act(async () => { await router.navigate('/login?from=%2Ftest-online%2Fattempt%2Fprivate') })
  await waitFor(() => router.state.location.pathname === '/student/dashboard')
  assert.equal(attempt.mock.callCount(), 1)
  attempt.mock.mockImplementation(async () => ({ studentId: 'student-b' }))
  await act(async () => { await router.navigate('/login?returnUrl=%2Ftest-history%2Fmine') })
  await waitFor(() => router.state.location.pathname === '/test-history/mine')
})
