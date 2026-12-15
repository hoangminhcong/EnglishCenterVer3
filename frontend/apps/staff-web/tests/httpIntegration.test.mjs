import assert from 'node:assert/strict'
import test from 'node:test'
import { testAuthoringApi } from '../src/features/learning/api/testAuthoringApi.ts'
import { coursesApi } from '../src/features/courses/api/coursesApi.ts'
import { authService } from '../src/features/auth/services/authService.ts'
import { readStaffIdentityStore, writeStaffIdentityStore } from '../src/features/auth/mocks/staffIdentityMockStore.ts'
import { isPermittedStaffRoute } from '../src/services/permissions/permissions.config.ts'
import { runWorkflow } from '../src/services/mock/roleWorkflows/store.mjs'
import { seed } from '../src/services/mock/roleWorkflows/seed.mjs'

test('staff can browse sample courses and restore an empty session offline', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected network request') })
  assert.ok((await coursesApi.listCourses()).length > 0)
  assert.equal(await authService.getCurrentSession(), null)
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
    await authService.logout()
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

  const result = await authService.login({ identifier: 'tuvan', password: 'Staff@2026', rememberMe: false })
  assert.equal(result.outcome, 'AUTHENTICATED')
  const session = await authService.getCurrentSession()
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
