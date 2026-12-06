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
const { AuthPage } = await import('../src/features/auth/pages/AuthPage.tsx')
const { authService, authSessionStore } = await import('../src/features/auth/services/authService.ts')

let root
let router

beforeEach(() => {
  browser.localStorage.clear()
  browser.sessionStorage.clear()
  document.body.innerHTML = '<div id="test-root"></div>'
  root = createRoot(document.getElementById('test-root'))
})

afterEach(async () => {
  await act(async () => root.unmount())
  router.dispose()
})

after(() => browser.happyDOM.close())

async function openForm(path) {
  router = createMemoryRouter([
    { path: '/login', element: createElement(AuthPage) },
    { path: '/register', element: createElement(AuthPage, { defaultTab: 'register' }) },
    { path: '/student/dashboard', element: createElement('p', null, 'Student dashboard') },
  ], { initialEntries: [path] })
  await act(async () => {
    root.render(createElement(StrictMode, null, createElement(RouterProvider, { router })))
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
  t.mock.method(authSessionStore, 'getCurrentUser', () => ({ defaultLandingRoute: '/student/dashboard' }))
  await fill({ 'login-identifier': 'old', 'login-password': 'oldpass' })
  await fill({ 'login-identifier': 'latest', 'login-password': 'Latest123' })
  await act(async () => document.querySelector('[name="rememberMe"]').click())
  await submit('loginForm')
  await submit('loginForm')
  assert.equal(login.mock.callCount(), 1)
  assert.deepEqual(login.mock.calls[0].arguments[0], {
    identifier: 'latest', password: 'Latest123', rememberMe: false,
  })
  await act(async () => finishLogin({ outcome: 'SUCCESS' }))
  assert.equal(router.state.location.pathname, '/student/dashboard')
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

test('staff credentials show the staff portal notice and clear the password', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected network request') })
  await openForm('/login')
  await fill({ 'login-identifier': 'admin@ec.test', 'login-password': 'Staff123' })
  await submit('loginForm')
  assert.equal(router.state.location.pathname, '/login')
  assert.equal(network.mock.callCount(), 0)
  assert.match(document.body.textContent, /Mở cổng nhân sự để tiếp tục/)
  assert.equal(document.getElementById('login-password').value, '')
})

test('register, login, restore and logout use only the local demo session', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected network request') })
  await openForm('/register')
  await fill(registration)
  await submit('registerForm')
  await waitFor(() => router.state.location.pathname === '/login')
  assert.equal(document.getElementById('login-identifier').value, 'test.auth.form')
  await fill({ 'login-password': 'Wrong123' })
  await submit('loginForm')
  await waitFor(() => !document.querySelector('button[type="submit"]').disabled)
  assert.equal(router.state.location.pathname, '/login')
  assert.equal(authSessionStore.getCurrentUser(), null)
  await fill({ 'login-password': 'Password123' })
  await submit('loginForm')
  await waitFor(() => router.state.location.pathname === '/student/dashboard')
  assert.equal(authSessionStore.getCurrentUser().username, 'test.auth.form')
  const id = authSessionStore.getCurrentUser().id
  assert.ok(id)
  await act(async () => { await authService.restoreSession() })
  assert.equal(authSessionStore.getCurrentUser().id, id)
  await act(async () => { await authService.logout(); await authService.restoreSession() })
  assert.equal(authSessionStore.getCurrentUser(), null)
  assert.equal(network.mock.callCount(), 0)
})
