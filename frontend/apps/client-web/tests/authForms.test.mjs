import { authFixture } from './auth-api-fixture.mjs'
import assert from 'node:assert/strict'
import { after, afterEach, beforeEach, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Window } from 'happy-dom'

const browser = new Window({ url: 'http://localhost:5173/' })
for (const key of [
  'window', 'document', 'localStorage', 'sessionStorage', 'navigator',
  'HTMLElement', 'HTMLInputElement', 'HTMLFormElement', 'Element', 'Node',
  'Event', 'FormData',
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
const { RequireStudent } = await import('../src/app/router/RequireStudent.tsx')
const { default: UserAccountDropdown } = await import('../src/features/auth/components/UserAccountDropdown.tsx')
const { AuthPage } = await import('../src/features/auth/pages/AuthPage.tsx')
const { authService, authSessionStore } = await import('../src/features/auth/services/authService.ts')
const { demoStudentIdentity, DEMO_ENROLLMENTS_PREFIX } = await import('@english-center/contracts')
const { consultationApi } = await import('../src/features/consultation/api/consultationApi.ts')
const { runWorkflow, getStudentEnrollments } = await import('../../staff-web/src/services/mock/roleWorkflows/store.mjs')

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
    { path: '/register', element: createElement(AuthPage, { defaultTab: 'register' }) },
    { element: createElement(RequireStudent), children: [
      { path: '/test-online/*', element: createElement(UserAccountDropdown) },
      { path: '/test-history/*', element: createElement(UserAccountDropdown) },
    ] },
    { element: createElement(RequireStudent, { course: true }), children: [
      { path: '/student/*', element: createElement(UserAccountDropdown) },
      { path: '/demo/student/*', element: createElement(UserAccountDropdown) },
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
    api.signIn(demoStudentIdentity.id)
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

test('consultation, account, confirmed registration and cancellation grant distinct access', async () => {
  await consultationApi.submit({
    source: 'footer-form', fullName: registration['reg-fullname'], phone: registration['reg-phone'],
    courseName: 'TOEIC Nền tảng',
  })
  const [lead] = JSON.parse(localStorage.getItem('ec_client_sample_consultations'))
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
  for (const path of ['/student/dashboard', '/student/vocabulary/lesson', '/demo/student/assignments']) {
    await act(async () => { await router.navigate(path) })
    await waitFor(() => router.state.location.pathname === '/test-online')
  }
  await act(async () => document.querySelector('[aria-haspopup="menu"]').click())
  assert.match(document.body.textContent, /Lịch sử bài làm/)
  assert.doesNotMatch(document.body.textContent, /Khóa học của tôi/)

  const sales = (method, path, body) => runWorkflow(
    { role: 'SALES', user: { id: 'acc-stf-002', displayName: 'Tư vấn' } },
    method, '/staff/sales/' + path, {}, body,
  )
  const sync = async () => {
    localStorage.setItem(DEMO_ENROLLMENTS_PREFIX + user.id, JSON.stringify(getStudentEnrollments(user.id)))
    await act(async () => { await queryClient.resetQueries({ queryKey: ['student-portal'] }) })
  }
  await sales('POST', 'leads/' + lead.id + '/claim')
  const payload = { leadId: lead.id, courseId: 'foundation', classId: 'f01', kind: 'SINGLE' }
  const duplicate = { ...user, id: 'duplicate', email: 'another@example.com' }
  localStorage.setItem('ec_demo_student_directory', JSON.stringify([user, duplicate]))
  assert.equal((await sales('POST', 'registrations/preview', payload)).clientStudentId, null)
  localStorage.setItem('ec_demo_student_directory', JSON.stringify([user]))
  const preview = await sales('POST', 'registrations/preview', payload)
  assert.equal(preview.clientStudentId, user.id)
  assert.deepEqual(getStudentEnrollments(user.id), [])
  await assert.rejects(async () => sales('POST', 'registrations', {
    ...payload, clientStudentId: 'another-student', offerVersion: preview.offerVersion,
  }), /Tài khoản học viên vừa thay đổi/)
  const saved = await sales('POST', 'registrations', {
    ...payload, clientStudentId: preview.clientStudentId, offerVersion: preview.offerVersion,
  })
  assert.deepEqual(getStudentEnrollments('another-student'), [])
  await sync()
  await waitFor(() => document.body.textContent.includes('Khóa học của tôi'))
  assert.equal(queryClient.getQueryData(['student-portal', 'dataset', user.id]).classInfo.classCode, 'FD-01')
  await act(async () => { await router.navigate('/student/dashboard') })
  assert.equal(router.state.location.pathname, '/student/dashboard')
  await sales('POST', 'registrations/' + saved.id + '/status', { version: saved.version })
  await sync()
  await waitFor(() => router.state.location.pathname === '/test-online')
  await act(async () => { await authService.logout() })
  assert.equal(router.state.location.pathname, '/login')
})
