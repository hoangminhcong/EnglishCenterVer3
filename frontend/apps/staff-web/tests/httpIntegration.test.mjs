import assert from 'node:assert/strict'
import test from 'node:test'
import { testAuthoringApi } from '../src/features/learning/api/testAuthoringApi.ts'
import { coursesApi } from '../src/features/courses/api/coursesApi.ts'
import { mockAuthAdapter } from '../src/features/auth/adapters/mockAuthAdapter.ts'
import { cmsApi } from '../src/features/content/api/cmsApi.ts'
import { uploadMedia } from '../src/features/content/api/mediaApi.ts'
import { accountsApi } from '../src/features/accounts/api/accountsApi.ts'
import { authService } from '../src/features/auth/services/authService.ts'
import { readStaffIdentityStore, writeStaffIdentityStore } from '../src/features/auth/mocks/staffIdentityMockStore.ts'
import { isPermittedStaffRoute } from '../src/services/permissions/permissions.config.ts'
import { runWorkflow } from '../src/services/mock/roleWorkflows/store.mjs'
import { seed } from '../src/services/mock/roleWorkflows/seed.mjs'

test('staff authenticates over HTTP, refreshes once on 401 and submits the displayed version', async (t) => {
  const calls = []
  const user = { portalType: 'STAFF', userId: 'u1', employeeId: 'e1', username: 'teacher',
    role: 'TEACHER', scopeType: 'OWN', permissions: ['grades.view'], fullName: 'Anh' }
  let renewed = false
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const route = new URL(url).pathname
    calls.push(route)
    assert.equal(options.credentials, 'include')
    if (route === '/api/v1/auth/login') {
      assert.equal(JSON.parse(options.body).portal, 'STAFF')
      return Response.json({ user, accessToken: 'initial' })
    }
    if (route === '/api/v1/auth/refresh' || route === '/api/v1/auth/logout') {
      assert.equal(options.headers['X-Portal'], 'STAFF')
      assert.equal(options.headers.Authorization, undefined)
      renewed = true
      return Response.json({ user, accessToken: 'renewed' })
    }
    assert.equal(route, '/api/v1/auth/me/profile')
    if (!renewed) return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })
    assert.equal(options.headers.Authorization, 'Bearer renewed')
    const changes = JSON.parse(options.body ?? '{}')
    if (options.method === 'PATCH') assert.deepEqual(changes, { version: 4, phone: '0901234567' })
    return Response.json({ ...user, ...changes, version: options.method === 'PATCH' ? 5 : 4 })
  })
  const result = await authService.login({ identifier: 'teacher', password: 'test' })
  assert.equal(result.session.employee.id, 'e1')
  assert.equal(result.session.scopes['grades.view'].type, 'OWN')
  const profile = await authService.getMyProfileBundle()
  const updated = await authService.updateOwnProfile({ phone: '0901234567', version: profile.version })
  assert.equal(updated.version, 5)
  await authService.logout()
  assert.equal(calls.filter(p => p.endsWith('/refresh')).length, 1)
  assert.equal(calls.at(-1), '/api/v1/auth/logout')
})

test('staff can browse sample courses and restore an empty session offline', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected network request') })
  assert.ok((await coursesApi.listCourses()).length > 0)
  assert.equal(await mockAuthAdapter.getCurrentUser(), null)
  assert.equal(network.mock.callCount(), 0)
})

test('two exams with the same name get separate URLs and full TOEIC defaults', async () => {
  const input = { title: 'Đề luyện TOEIC', collectionGroup: 'Bộ đề mẫu' }
  const first = await testAuthoringApi.createDraftTest(input)
  const second = await testAuthoringApi.createDraftTest(input)
  assert.notEqual(first.slug, second.slug)
  assert.notEqual(first.code, second.code)
  assert.equal(first.collectionGroup, input.collectionGroup)
  assert.equal(first.durationMinutes, 120)
  assert.equal(first.testType, 'Full Test 7 Parts')
  assert.deepEqual(first.parts.map(part => part.partNumber), [1, 2, 3, 4, 5, 6, 7])
})

test('tuvan can sign in and resume sales on a browser that stored only students', async (t) => {
  t.after(async () => {
    await mockAuthAdapter.logout()
    localStorage.clear()
  })
  const identity = readStaffIdentityStore()
  const removed = new Set(identity.roleAssignments.filter(r => r.roleId === 'SALES').map(r => r.userId))
  identity.userAccounts = identity.userAccounts.filter(a => !removed.has(a.id))
  identity.employeeProfiles = identity.employeeProfiles.filter(p => !removed.has(p.userId))
  identity.roleAssignments = identity.roleAssignments.filter(r => !removed.has(r.userId))
  identity.employeeProfiles[0].fullName = 'Edited profile'
  writeStaffIdentityStore(identity)

  const db = seed()
  db.students = db.leads.filter(l => l.bucket === 'MINE').map(({ ownerId: _owner, bucket: _bucket, ...student }) => student)
  delete db.leads
  db.students[0].fullName = 'Edited student'
  db.enrollments = db.enrollments.map(({ leadId, ownerId: _owner, ...e }) => ({ ...e, studentId: leadId }))
  localStorage.setItem('ec_role_workflows_v1', JSON.stringify(db))

  const result = await mockAuthAdapter.login({ identifier: 'tuvan', password: 'Staff@2026', rememberMe: false })
  assert.equal(result.outcome, 'AUTHENTICATED')
  const session = await mockAuthAdapter.getCurrentUser()
  assert.equal(session.role, 'SALES')
  assert.equal(session.defaultLandingRoute, '/sales/dashboard')
  for (const path of ['/sales/dashboard', '/sales/courses', '/sales/registrations/new', '/sales/registrations']) {
    assert.ok(isPermittedStaffRoute(session, path), path)
  }
  assert.equal(isPermittedStaffRoute(session, '/accounts'), false)
  const saved = readStaffIdentityStore()
  assert.equal(saved.employeeProfiles[0].fullName, 'Edited profile')
  assert.equal(saved.userAccounts.filter(a => a.username === 'tuvan').length, 1)
  const get = (path, params) => runWorkflow(session, 'GET', path, params)
  assert.equal(get('/staff/sales/registrations').items[0].fullName, 'Edited student')
  assert.ok(get('/staff/training/center-classes').length)
  const { items: [lead] } = get('/staff/sales/leads', { bucket: 'WEB_UNASSIGNED' })
  await runWorkflow(session, 'POST', '/staff/sales/leads/' + lead.id + '/claim')
  assert.equal(get('/staff/sales/leads/' + lead.id).bucket, 'MINE')
  assert.equal(get('/staff/sales/dashboard').registeredCustomers, db.enrollments.length)
})

test('admin uses the staff bearer, encoded filters and server-issued passwords on all seven routes', async (t) => {
  const user = { portalType: 'STAFF', userId: 'u1', employeeId: 'e1', username: 'manager',
    role: 'ADMIN', scopeType: 'ALL', permissions: ['accounts.view', 'roles.view'], fullName: 'Manager' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, searchParams } = new URL(url)
    if (pathname === '/api/v1/auth/login') return Response.json({ user, accessToken: 'staff-admin' })
    if (pathname === '/api/v1/auth/logout') return Response.json({})
    assert.equal(new Headers(options.headers).get('authorization'), 'Bearer staff-admin')
    if (pathname === '/api/v1/auth/me/profile') return Response.json(user)
    const body = options.body ? JSON.parse(options.body) : undefined
    calls.push([options.method, pathname.replace('/api/v1/staff/', ''), body])
    if (options.method === 'GET' && pathname.endsWith('/users')) {
      assert.deepEqual(Object.fromEntries(searchParams), { q: 'Hà & Minh+', page: '2', pageSize: '25', role: 'SALES' })
    }
    return Response.json({ temporaryPassword: 'one-time' })
  })
  await authService.login({ identifier: 'manager', password: 'test' })
  await accountsApi.listRolesMatrix()
  await accountsApi.listAccounts({ q: 'Hà & Minh+', page: 2, pageSize: 25, role: 'SALES' })
  const create = { username: 'staff', fullName: 'An Nguyen', email: 'a@example.org', role: 'SALES' }
  assert.equal((await accountsApi.createStaffUser(create)).temporaryPassword, 'one-time')
  await accountsApi.updateStaffProfile('u2', { version: 1, departmentId: null })
  await accountsApi.lock('u2', 2, 'reason')
  await accountsApi.unlock('u2', 3)
  await accountsApi.triggerPasswordReset('u2')
  await authService.logout()
  assert.deepEqual(calls, [
    ['GET', 'roles', undefined], ['GET', 'users', undefined], ['POST', 'users', create],
    ['PATCH', 'users/u2', { version: 1, departmentId: null }],
    ['POST', 'users/u2/lock', { version: 2, reason: 'reason' }],
    ['POST', 'users/u2/unlock', { version: 3 }],
    ['POST', 'users/u2/password-reset', undefined],
  ])
})

test('CMS uses staff bearer and server IDs while media travels as multipart and scores are calculated by the API', async t => {
  const user = { portalType: 'STAFF', userId: 'u1', employeeId: 'e1', username: 'manager',
    role: 'ADMIN', scopeType: 'ALL', permissions: ['news.view'], fullName: 'Manager' }
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const route = new URL(url).pathname.replace('/api/v1/', '')
    if (route === 'auth/login') return Response.json({ user, accessToken: 'cms-test' })
    if (route === 'auth/logout') return Response.json({})
    const headers = new Headers(options.headers)
    assert.equal(headers.get('authorization'), 'Bearer cms-test')
    if (route === 'auth/me/profile') return Response.json(user)
    requests.push(options.method + ' ' + route)
    if (route === 'staff/media/upload') {
      assert.equal(headers.has('Content-Type'), false)
      assert.equal(options.body.get('category'), 'NEWS')
      assert.equal(options.body.get('file').name, 'image.png')
      return Response.json({ id: 'asset', publicUrl: 'https://example.org/upload.png', mimeType: 'image/png' })
    }
    const input = options.body && JSON.parse(options.body)
    if (route.endsWith('center-info')) {
      if (input) {
        assert.equal(input.socialLinks.facebook, 'https://example.org')
        assert.equal(input.updatedBy, undefined)
      }
      return Response.json({ socialLinks: { facebook: 'https://example.org' }, workingHours: [] })
    }
    if (route.includes('/achievements') && input) {
      assert.equal(input.totalScore, undefined)
      assert.equal(input.slug, undefined)
      assert.equal(input.publicConsentGranted, false)
    }
    if (route.includes('/branches') && input) {
      assert.equal(input.id, undefined)
      assert.equal(input.code, 'CS01')
    }
    if (route.includes('/news') && input) {
      assert.equal(input.thumbnailUrl, 'https://example.org/upload.png')
      assert.equal(input.slug, undefined)
    }
    return Response.json(input ?? [])
  })
  await authService.login({ identifier: 'admin', password: 'test' })
  await cmsApi.updateCenterInfo(await cmsApi.getCenterInfo())
  await cmsApi.listBranches()
  await cmsApi.upsertBranch({ code: 'CS01', id: '' })
  await cmsApi.upsertBranch({ code: 'CS01', id: 'branch-1' })
  const uploaded = await uploadMedia(new File(['stub'], 'image.png', { type: 'image/png' }), 'NEWS')
  await cmsApi.listNews()
  const article = { title: 'Article', status: 'draft', thumbnailUrl: uploaded.url, slug: '' }
  await cmsApi.upsertNews(article)
  await cmsApi.upsertNews({ ...article, id: 'article-1', status: 'published' })
  await cmsApi.listAchievements()
  const record = { listeningScore: 430, readingScore: 455, totalScore: 0, publicConsentGranted: false, slug: 'ignored' }
  await cmsApi.upsertAchievement(record)
  await cmsApi.upsertAchievement({ ...record, id: 'item-1' })
  await authService.logout()
  assert.deepEqual(requests, [
    'GET staff/cms/center-info', 'PUT staff/cms/center-info', 'GET staff/cms/branches',
    'POST staff/cms/branches', 'PUT staff/cms/branches/branch-1', 'POST staff/media/upload',
    'GET staff/cms/news', 'POST staff/cms/news', 'PUT staff/cms/news/article-1',
    'GET staff/cms/achievements', 'POST staff/cms/achievements', 'PUT staff/cms/achievements/item-1',
  ])
})
