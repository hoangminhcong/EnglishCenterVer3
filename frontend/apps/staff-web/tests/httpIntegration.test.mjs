import assert from 'node:assert/strict'
import test from 'node:test'
import { testAuthoringApi } from '../src/features/learning/api/testAuthoringApi.ts'
import { coursesApi } from '../src/features/courses/api/coursesApi.ts'
import { cmsApi } from '../src/features/content/api/cmsApi.ts'
import { uploadMedia } from '../src/features/content/api/mediaApi.ts'
import { accountingApi, payrollCommands } from '../src/features/accounting/accountingApi.ts'
import { accountsApi } from '../src/features/accounts/api/accountsApi.ts'
import { authService } from '../src/features/auth/services/authService.ts'
import { salesApi } from '../src/features/sales/services/salesApi.ts'
import { isPermittedStaffRoute } from '../src/services/permissions/permissions.config.ts'
import { trainingApi } from '../src/features/training/api/trainingApi.ts'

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

test('accountant sends course IDs and both revisions to the authorized payroll endpoints', async (t) => {
  const user = { portalType: 'STAFF', userId: 'u2', employeeId: 'e2', username: 'finance',
    role: 'ACCOUNTANT', scopeType: 'ALL', permissions: ['finance.payroll.view', 'finance.payroll.update'],
    defaultLandingRoute: '/accounting/overview', fullName: 'Kế toán' }
  const revision = { version: 3, settingsVersion: 8 }
  const rates = { teacher: { first: 400000, second: 420000 }, academicBase: 0, perClass: 0, salesBase: 0, percent: 5 }
  const path = '/api/v1/staff/accounting/payroll/2026-12'
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname } = new URL(url)
    if (pathname.endsWith('/auth/login')) return Response.json({ user, accessToken: 'sample' })
    if (pathname.endsWith('/auth/logout')) return new Response(null, { status: 204 })
    assert.equal(options.headers.Authorization, 'Bearer sample')
    if (pathname.endsWith('/auth/me/profile')) return Response.json(user)
    calls.push(options.method + ' ' + pathname)
    if (pathname === path) return Response.json({ ...revision, courses: [], lines: [], rates, locked: false })
    assert.deepEqual(JSON.parse(options.body), { revision, rates, apply: true })
    return new Response(null, { status: 204 })
  })
  const { session } = await authService.login({ identifier: 'finance', password: 'test' })
  assert.equal(isPermittedStaffRoute(session, '/accounting/payroll'), true)
  const data = await accountingApi.payroll('2026-12')
  await payrollCommands('2026-12', data).configure(data.rates, true)
  assert.deepEqual(calls, ['GET ' + path, 'PUT ' + path + '/rates'])
  await authService.logout()
})

test('refund selector requests eligible receipts independently of the selected month', async (t) => {
  const user = { portalType: 'STAFF', userId: 'u2', employeeId: 'e2', username: 'finance',
    role: 'ACCOUNTANT', scopeType: 'ALL', permissions: ['finance.payments.view', 'finance.refunds.create'],
    defaultLandingRoute: '/accounting/payments', fullName: 'Kế toán' }
  const rows = [{ enrollmentId: 'a', bookedOn: '2026-10-21' }, { enrollmentId: 'b', bookedOn: '2026-11-12' }]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, search } = new URL(url)
    if (pathname.endsWith('/auth/login')) return Response.json({ user, accessToken: 'sample' })
    if (pathname.endsWith('/auth/logout')) return new Response(null, { status: 204 })
    if (pathname.endsWith('/auth/me/profile')) return Response.json(user)
    assert.equal(options.headers.Authorization, 'Bearer sample')
    assert.equal(options.method, 'GET')
    assert.equal(pathname + search, '/api/v1/staff/accounting/refundable-payments')
    return Response.json(rows)
  })
  await authService.login({ identifier: 'finance', password: 'test' })
  assert.deepEqual(await accountingApi.refundablePayments(), rows)
  await authService.logout()
})

test('a rejected demo login never opens an offline staff session', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/api/v1/auth/login')
    assert.equal(JSON.parse(options.body).identifier, 'admin.demo')
    return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })
  })
  await assert.rejects(authService.login({ identifier: 'admin.demo', password: 'test' }), { status: 401 })
  assert.equal(network.mock.callCount(), 1)
})

test('an expired staff session cannot load courses from local data', async (t) => {
  const paths = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    paths.push(new URL(url).pathname)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-Portal'], 'STAFF')
    return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })
  })
  assert.equal(await authService.getCurrentSession(), null)
  await assert.rejects(coursesApi.listCourses(), { status: 401 })
  assert.ok(paths.length > 0)
  assert.ok(paths.every(path => path === '/api/v1/auth/refresh'))
})

test('draft exams keep server identifiers and get all seven parts when empty', async (t) => {
  const user = { portalType: 'STAFF', userId: 'u1', employeeId: 'e1', username: 'editor',
    role: 'ADMIN', scopeType: 'ALL', permissions: [], fullName: 'Editor' }
  const input = { title: 'Đề luyện TOEIC', collectionGroup: 'Bộ đề mẫu' }
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname } = new URL(url)
    if (pathname === '/api/v1/auth/login') return Response.json({ user, accessToken: 'editor' })
    if (pathname === '/api/v1/auth/logout') return new Response(null, { status: 204 })
    assert.equal(options.headers.Authorization, 'Bearer editor')
    if (pathname === '/api/v1/auth/me/profile') return Response.json(user)
    assert.equal(pathname, '/api/v1/staff/learning/tests')
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), { ...input, conversionTableId: null })
    count++
    return Response.json({ ...input, id: 'id-' + count, code: 'EC-' + count, slug: 'exam-' + count,
      durationMinutes: 120, standardTotalQuestions: 200, parts: [] }, { status: 201 })
  })
  await authService.login({ identifier: 'editor', password: 'test' })
  try {
    const first = await testAuthoringApi.createDraftTest(input)
    const second = await testAuthoringApi.createDraftTest(input)
    assert.deepEqual([first.slug, second.slug], ['exam-1', 'exam-2'])
    assert.deepEqual([first.code, second.code], ['EC-1', 'EC-2'])
    assert.equal(first.collectionGroup, input.collectionGroup)
    assert.equal(first.durationMinutes, 120)
    assert.equal(first.testType, 'Full Test 7 Parts')
    assert.deepEqual(first.parts.map(part => part.partNumber), [1, 2, 3, 4, 5, 6, 7])
  } finally {
    await authService.logout()
  }
})

test('Sales uses the staff session, server pages, preview and the same key on a retry', async (t) => {
  const user = { portalType: 'STAFF', userId: 'u2', employeeId: 'e2', username: 'advisor',
    role: 'SALES', scopeType: 'OWN', fullName: 'Sale', defaultLandingRoute: '/sales/dashboard',
    permissions: ['sales.dashboard.view', 'sales.courses.view', 'sales.leads.view', 'sales.leads.update',
      'sales.registrations.view', 'sales.registrations.create', 'sales.registrations.update'] }
  const record = { leadId: 'lead', classId: 'c', kind: 'SINGLE', courseId: 'course' }
  const confirmation = { ...record, offerVersion: 4, clientStudentId: 'student' }
  let submitted = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, searchParams } = new URL(url)
    if (pathname === '/api/v1/auth/login') return Response.json({ user, accessToken: 'staff' })
    if (pathname === '/api/v1/auth/logout') return Response.json({})
    assert.equal(options.headers.Authorization, 'Bearer staff')
    if (pathname === '/api/v1/auth/me/profile') return Response.json(user)
    if (pathname === '/api/v1/staff/sales/leads') {
      if (searchParams.get('bucket') === 'MINE') {
        assert.equal(searchParams.get('availableOnly'), 'true')
        assert.equal(searchParams.get('registrationId'), 'r')
        return Response.json({ items: [{ leadId: 'lead' }], total: 1 })
      }
      assert.equal(searchParams.has('availableOnly'), false)
      assert.equal(searchParams.get('bucket'), 'WEB_UNASSIGNED')
      assert.equal(searchParams.get('q'), 'An & Hà')
      assert.equal(searchParams.get('page'), '2')
      return Response.json({ items: [{ leadId: 'lead' }], total: 23 })
    }
    if (pathname.endsWith('/leads/lead/claim')) return Response.json({ ...record, bucket: 'MINE' })
    if (pathname.endsWith('/registrations/preview')) return Response.json(confirmation)
    if (pathname.endsWith('/registrations/r/status')) {
      assert.deepEqual(JSON.parse(options.body), { toStatus: 'CANCELLED', version: 2 })
      return Response.json({ registrationStatus: 'CANCELLED' })
    }
    assert.equal(pathname, '/api/v1/staff/sales/registrations')
    assert.equal(options.method, 'POST')
    assert.deepEqual(JSON.parse(options.body), confirmation)
    assert.equal(options.headers['Idempotency-Key'], 'same-key')
    submitted++
    return Response.json({ ...confirmation, registrationId: 'r' }, { status: 201 })
  })
  const { session } = await authService.login({ identifier: user.username, password: 'test' })
  for (const path of ['/sales/dashboard', '/sales/courses', '/sales/registrations/new', '/sales/registrations']) {
    assert.ok(isPermittedStaffRoute(session, path), path)
  }
  assert.equal(isPermittedStaffRoute(session, '/accounts'), false)
  const page = await salesApi.leads({ bucket: 'WEB_UNASSIGNED', page: 2, q: 'An & Hà' })
  assert.equal(page.total, 23)
  assert.equal((await salesApi.claim(page.items[0].leadId)).bucket, 'MINE')
  const editable = await salesApi.leads({ bucket: 'MINE', availableOnly: true, registrationId: 'r' })
  assert.equal(editable.total, 1)
  const preview = await salesApi.preview(record)
  const saved = await salesApi.createRegistration(preview, 'same-key')
  assert.equal((await salesApi.createRegistration(preview, 'same-key')).registrationId, saved.registrationId)
  assert.equal(submitted, 2)
  assert.equal((await salesApi.cancel(saved.registrationId, 2)).registrationStatus, 'CANCELLED')
  await authService.logout()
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

test('staff course and combo APIs use HTTP with the displayed versions and ordered UUIDs', async (t) => {
  const calls = []
  const user = { portalType: 'STAFF', userId: 'u1', employeeId: 'e1', username: 'manager',
    role: 'ADMIN', scopeType: 'ALL', permissions: ['courses.view', 'courses.create', 'courses.update'], fullName: 'An' }
  const a = crypto.randomUUID(), b = crypto.randomUUID(), comboId = crypto.randomUUID()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, search } = new URL(url)
    if (pathname === '/api/v1/auth/login') return Response.json({ user, accessToken: 'catalog-test' })
    if (pathname === '/api/v1/auth/logout') return Response.json({})
    assert.equal(options.headers.Authorization, 'Bearer catalog-test')
    if (pathname === '/api/v1/auth/me/profile') return Response.json(user)
    const body = JSON.parse(options.body ?? '{}')
    const route = pathname.replace('/api/v1/staff/', '')
    calls.push(options.method + ' ' + route + search)
    if (options.method === 'GET') return Response.json([])
    assert.equal('id' in body || 'firstCourseId' in body, false)
    assert.equal(body.version, options.method === 'PUT' ? 3 : undefined)
    if (route.startsWith('course-combos')) {
      assert.deepEqual(body.courseIds, options.method === 'PUT' ? [b, a] : [a, b])
    } else {
      assert.equal(body.minEntryScore, null)
      assert.equal(body.isFeatured, true)
      assert.equal(body.thumbnailUrl, '/course.png')
    }
    return Response.json({ ...body, version: 4 })
  })
  await authService.login({ identifier: 'manager', password: 'test' })
  try {
    await coursesApi.listCourses({ context: 'CLASS_CREATE', status: 'ACTIVE' })
    await coursesApi.listCourses({ context: 'CURRICULUM' })
    const course = { name: 'TOEIC', code: 'FD', slug: 'fd', sessionsCount: 1, listedTuitionVnd: 0,
      minEntryScore: null, thumbnailUrl: '/course.png', status: 'DRAFT', isFeatured: true }
    await coursesApi.upsertCourse(course)
    await coursesApi.upsertCourse({ ...course, id: a, version: 3, status: 'ACTIVE' })
    await coursesApi.listCombos()
    const combo = { name: 'Gói học', priceVnd: 1000, status: 'DRAFT', courseIds: [a, b] }
    await coursesApi.upsertCombo(combo)
    await coursesApi.upsertCombo({ ...combo, id: comboId, version: 3, courseIds: [b, a], firstCourseId: a })
    assert.deepEqual(calls, [
      'GET courses?context=CLASS_CREATE&status=ACTIVE', 'GET courses?context=CURRICULUM',
      'POST courses', 'PUT courses/' + a, 'GET course-combos', 'POST course-combos', 'PUT course-combos/' + comboId,
    ])
  } finally {
    await authService.logout()
  }
})

test('academic classes and lessons preserve backend UUIDs and versions', async (t) => {
  const user = { portalType: 'STAFF', userId: crypto.randomUUID(), employeeId: crypto.randomUUID(),
    role: 'ACADEMIC', scopeType: 'ALL', fullName: 'Giáo vụ', permissions: ['classes.update', 'course-content.update'] }
  const courseId = crypto.randomUUID(), classId = crypto.randomUUID()
  const lessonId = crypto.randomUUID(), applicationId = crypto.randomUUID()
  const input = { sessionNumber: 1, title: 'Buổi học', content: 'Nghe', activityType: 'review' }
  const path = '/api/v1/staff/academic/'
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, search } = new URL(url)
    if (pathname === '/api/v1/auth/login') return Response.json({ user, accessToken: 'academic' })
    if (pathname === '/api/v1/auth/logout') return new Response(null, { status: 204 })
    assert.equal(options.headers.Authorization, 'Bearer academic')
    if (pathname === '/api/v1/auth/me/profile') return Response.json(user)
    assert.ok(pathname.startsWith(path))
    calls.push([options.method, pathname.slice(path.length) + search, options.body && JSON.parse(options.body)])
    return Response.json({})
  })
  await authService.login({ identifier: 'academic', password: 'test' })
  try {
    await trainingApi.academicClasses({ tab: 'APPROVAL' })
    await trainingApi.approve(classId, 3, applicationId)
    await trainingApi.syllabus(courseId)
    await trainingApi.createLesson(courseId, input)
    await trainingApi.updateLesson(courseId, lessonId, { ...input, version: 2 })
    assert.deepEqual(calls, [
      ['GET', 'classes?tab=APPROVAL', undefined],
      ['POST', 'classes/' + classId + '/approve', { version: 3, applicationId }],
      ['GET', 'course-syllabi?courseId=' + courseId, undefined],
      ['POST', 'courses/' + courseId + '/sessions', input],
      ['PATCH', 'courses/' + courseId + '/sessions/' + lessonId, { ...input, version: 2 }],
    ])
  } finally {
    await authService.logout()
  }
})
