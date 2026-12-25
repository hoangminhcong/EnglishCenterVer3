import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { Window } from 'happy-dom'

const browser = new Window({ url: 'http://localhost:5174/' })
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'localStorage']) {
  Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { createMemoryRouter, RouterProvider, matchPath } = await import('react-router-dom')
const { loginReturnPath } = await import('@english-center/utils')
const { createPortalAuth } = await import('@english-center/api-client')
const { AuthGuard } = await import('@/app/guards/AuthGuard')
const { PermissionGuard } = await import('@/app/guards/PermissionGuard')
const { StaffAuthProvider } = await import('@/features/auth/context/StaffAuthProvider')
const { STAFF_AUTH_SYNC_EVENT, STAFF_SESSION_KEY } = await import('@/features/auth/services/authService')
const { StaffLoginPage } = await import('@/features/auth/pages/StaffLoginPage')
const { staffPages, staffAliases } = await import('@/services/permissions/staffRoutes')
const { sidebarItems } = await import('@/services/permissions/navigation.config')
const { getPermissionsForRole, getDefaultLandingRouteForRole, isPermittedStaffRoute, staffDestination,
  resolveStaffDefaultHomePath } = await import('@/services/permissions/permissions.config')
after(() => browser.happyDOM.close())

function account(role) {
  const scopeType = ['TEACHER', 'SALES'].includes(role) ? 'OWN' : 'ALL'
  const scopes = Object.fromEntries(getPermissionsForRole(role).map(code => [code, { type: scopeType }]))
  return { role, scopeType, scopes, portalType: 'STAFF', accountType: 'STAFF', userId: role, username: role, employeeId: role,
    permissions: [...getPermissionsForRole(role)], defaultLandingRoute: getDefaultLandingRouteForRole(role) }
}

test('all five roles agree on page, alias, sidebar, home and return-path access', () => {
  for (const role of ['SALES', 'ACCOUNTANT', 'ADMIN', 'ACADEMIC', 'TEACHER']) {
    const user = account(role)
    const home = resolveStaffDefaultHomePath(user)
    assert.equal(home, user.defaultLandingRoute)
    for (const page of staffPages) {
      const path = page.path.replace(':testId', 'exam1') + '?page=2#section'
      assert.equal(isPermittedStaffRoute(user, path), page.role === role, role + ' ' + path)
      assert.equal(staffDestination(user, path), page.role === role ? path : home)
      const reduced = { ...user, permissions: user.permissions.filter(p => p !== page.permission) }
      assert.equal(isPermittedStaffRoute(reduced, path), false)
    }
    for (const alias of staffAliases) {
      const path = alias.path.replace(/:\w+/, 'abc')
      if (isPermittedStaffRoute(user, path)) assert.ok(isPermittedStaffRoute(user, alias.to))
    }
    for (const item of sidebarItems(user).flatMap(item => [item, ...item.children ?? []])) {
      assert.ok(isPermittedStaffRoute(user, item.path))
    }
    const spoofed = { ...user, scopes: { ...user.scopes, 'finance.payroll.view': { type: 'ALL' } }, defaultLandingRoute: '/accounting/payroll', permissions: [...user.permissions, 'finance.payroll.view'] }
    if (role !== 'ACCOUNTANT') assert.equal(staffDestination(spoofed, '/accounting/payroll'), home)
  }
  const restricted = account('ACCOUNTANT')
  restricted.scopes['finance.payroll.view'] = { type: 'OWN' }
  assert.equal(staffDestination(restricted, '/accounting/payroll'), '/accounting/overview')
  const admin = account('ADMIN')
  const path = '/learning/tests/t1?tab=edit#part2'
  assert.equal(staffDestination(admin, loginReturnPath(null, '?returnUrl=' + encodeURIComponent(path))), path)
  assert.equal(staffDestination(admin, loginReturnPath({ from: { pathname: '/accounts', search: '?q=T' } }, '')), '/accounts?q=T')
  for (const bad of ['//host', '/\\host', '/login?from=/accounts', '/accounts/%2e%2e', '/accounts/roles/..',
    '/learning/tests/%2F', '/unknown', '/403', '/staff', '/student/dashboard', '/sales/dashboard']) {
    assert.equal(staffDestination(admin, bad), '/dashboard')
  }
  const sales = account('SALES')
  sales.permissions = sales.permissions.filter(p => p !== 'sales.registrations.create')
  assert.equal(isPermittedStaffRoute(sales, '/sales/registrations/new'), false)
  assert.equal(isPermittedStaffRoute(sales, '/sales/registrations/%6Eew'), false)
  assert.ok(matchPath('/sales/registrations/:id', '/sales/registrations/new'))
  const teacher = account('TEACHER')
  teacher.permissions = teacher.permissions.filter(p => p !== 'grades.view')
  assert.equal(isPermittedStaffRoute(teacher, '/teacher/progress'), false)
  assert.equal(resolveStaffDefaultHomePath({ ...teacher, permissions: [] }), '/no-access')
})

test('storage, focus and auth sync replace a stale route, explicit access shows a safe 403', async t => {
  let active = account('ACCOUNTANT')
  t.mock.method(globalThis, 'fetch', async url => {
    const path = new URL(url).pathname
    if (!active) return Response.json({}, { status: 401 })
    if (path.endsWith('/auth/refresh')) return Response.json({ user: active, accessToken: 'sample-' + active.userId })
    assert.ok(path.endsWith('/auth/me/profile'), path)
    return Response.json(active)
  })
  const router = createMemoryRouter([
    { path: '/login', element: h(StaffLoginPage) },
    { element: h(AuthGuard, null, h(PermissionGuard)), children: [
      ...staffPages.map(p => ({ path: p.path, element: h('div', null, p.title) })),
      { path: '/no-access', handle: 'no-access', element: h('div', null, 'No access') },
      { path: '/403', element: null },
    ] },
  ], { initialEntries: ['/accounting/payroll'] })
  const root = createRoot(document.body)
  t.after(async () => {
    await act(async () => root.unmount())
    router.dispose()
  })
  const sync = async event => act(async () => { browser.dispatchEvent(event) })
  const go = async path => act(async () => { await router.navigate(path) })
  const path = () => router.state.location.pathname
  await act(async () => root.render(h(StaffAuthProvider, null, h(RouterProvider, { router }))))
  assert.equal(path(), '/accounting/payroll')
  assert.match(document.body.textContent, /Trả lương/)
  active.scopeType = 'OWN'
  await sync(new Event('focus'))
  assert.equal(path(), '/no-access')
  active.scopeType = 'ALL'
  await sync(new Event('focus'))
  await go('/accounting/payroll')
  active = account('SALES')
  await sync(new browser.StorageEvent('storage', { key: STAFF_SESSION_KEY }))
  assert.equal(path(), '/sales/dashboard')
  assert.equal(router.state.historyAction, 'REPLACE')
  await go('/sales/courses?page=3')
  await go('/accounting/payroll')
  assert.match(document.body.textContent, /Hạn chế truy cập/)
  assert.match(document.title, /403/)
  assert.doesNotMatch(document.body.textContent, /finance\.|Quyền yêu cầu|Trả lương/)
  const links = Array.from(document.querySelectorAll('a'))
  assert.equal(links.find(a => a.textContent === 'Về trang làm việc').getAttribute('href'), '/sales/dashboard')
  const back = links.find(a => a.textContent === 'Quay lại')
  assert.equal(back.getAttribute('href'), '/sales/courses?page=3')
  await act(async () => back.click())
  assert.equal(path(), '/sales/courses')
  assert.doesNotMatch(document.title, /403/)
  active.permissions = ['sales.dashboard.view']
  await sync(new Event('focus'))
  assert.equal(path(), '/sales/dashboard')
  active = { ...account('TEACHER'), userId: 'SALES' }
  await sync(new Event(STAFF_AUTH_SYNC_EVENT))
  assert.equal(path(), '/teacher/dashboard')
  active.permissions = []
  await sync(new Event('focus'))
  assert.equal(path(), '/no-access')
  active = account('ACCOUNTANT')
  await sync(new Event('focus'))
  assert.equal(path(), '/accounting/overview')
  await go('/accounting/payroll')
  active = null
  await sync(new Event('focus'))
  assert.equal(path(), '/login')
  assert.equal(router.state.location.state.from, '/accounting/payroll')
  active = account('SALES')
  await sync(new Event(STAFF_AUTH_SYNC_EVENT))
  assert.equal(path(), '/sales/dashboard')
  await go('/login?returnUrl=%2Faccounting%2Fpayroll')
  assert.equal(path(), '/sales/dashboard')
  await go('/login?returnUrl=%2Fsales%2Fcourses')
  assert.equal(path(), '/sales/courses')
})

test('an old request cannot be replayed as a different cookie owner or turn 403 into success', async t => {
  let active = account('ACCOUNTANT')
  const api = createPortalAuth('/api/v1', 'STAFF', () => {})
  let writes = 0
  let finish
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/auth/refresh')) return Response.json({ user: active, accessToken: 'sample-' + active.userId })
    if (url.endsWith('/forbidden')) return Response.json({ message: 'finance.payroll.view' }, { status: 403 })
    writes++
    return new Promise(resolve => { finish = resolve })
  })
  await api.current(true)
  const request = api.authorized('POST', '/update', {})
  active = account('SALES')
  await api.current(true)
  finish(Response.json({}, { status: 401 }))
  await assert.rejects(request, { status: 401 })
  assert.equal(writes, 1)
  await assert.rejects(api.authorized('GET', '/forbidden'), err => err.status === 403 && !err.message.includes('finance.'))
})

test('notification dropdown filters cached links again against the current session', async t => {
  const { StaffHeader } = await import('@/layouts/StaffLayout/StaffHeader')
  const { StaffAuthContext } = await import('@/features/auth/context/staffAuthContextInstance')
  const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } })
  const user = { id: 'sales', fullName: 'Sale', role: 'SALES', roles: ['SALES'] }
  const session = { ...account('SALES'), user }
  client.setQueryData(['staff', 'header-notifications', user.id, session.role], [
    { id: '1', title: 'Khách hàng', to: '/sales/dashboard?bucket=WEB_UNASSIGNED' },
    { id: '2', title: 'Bảng lương', to: '/accounting/payroll' },
    { id: '3', title: 'Link cũ', to: '/dead' },
  ])
  const router = createMemoryRouter([{ path: '*', element: h(StaffHeader) }])
  const root = createRoot(document.body)
  t.after(async () => {
    await act(async () => root.unmount())
    router.dispose()
    client.clear()
  })
  const show = () => act(async () => root.render(h(QueryClientProvider, { client },
    h(StaffAuthContext.Provider, { value: { session: { ...session }, user } }, h(RouterProvider, { router })))))
  await show()
  await act(async () => document.querySelector('.staff-notifications button').click())
  const links = () => Array.from(document.querySelectorAll('.staff-notifications a')).map(a => a.getAttribute('href'))
  assert.deepEqual(links(), ['/sales/dashboard?bucket=WEB_UNASSIGNED'])
  session.permissions = ['sales.dashboard.view']
  await show()
  assert.deepEqual(links(), [])
})
