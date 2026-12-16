import { authFixture } from './auth-api-fixture.mjs'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import test, { afterEach, beforeEach } from 'node:test'
import { createSessionRefresher } from '@english-center/api-client'
import { demoStudentIdentity, DEMO_STUDENT_ACCOUNTS_KEY } from '@english-center/contracts'
import { authService, authSessionStore } from '../src/features/auth/services/authService.ts'
import { courseApi } from '../src/features/courses/api/courseApi.ts'
import { studentPortalRepository } from '../src/features/student-portal/repositories/studentPortal.repository.ts'
import { attemptApi } from '../src/features/test-online/api/attemptApi.ts'
import { historyApi } from '../src/features/test-online/api/historyApi.ts'
import { ATTEMPTS_STORAGE_KEY, attemptStorageService } from '../src/features/test-online/services/attemptService.ts'
import { testApi } from '../src/features/test-online/api/testApi.ts'

const originalFetch = globalThis.fetch
let api
beforeEach(() => {
  api = authFixture()
  globalThis.fetch = api.fetch
})

async function signIn(id = demoStudentIdentity.id) {
  api.signIn(id)
  await authService.restoreSession()
}

test('refresh shares concurrent requests within a portal and does not retry a rejected cookie', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.example.org/api/v1/auth/refresh')
    assert.equal(options.method, 'POST')
    assert.equal(options.credentials, 'include')
    assert.equal(options.headers.Authorization, undefined)
    assert.equal(options.body, undefined)
    const portal = options.headers['X-Portal']
    if (portal === 'STAFF') return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 })
    assert.equal(portal, 'CLIENT')
    return Response.json({ accessToken: 'test', user: { portalType: portal } })
  })
  const client = createSessionRefresher('https://api.example.org/api/v1/', 'CLIENT')
  const staff = createSessionRefresher('https://api.example.org/api/v1/', 'STAFF')
  const [first, second] = await Promise.all([client(), client()])
  assert.equal(first, second)
  assert.equal(first.user.portalType, 'CLIENT')
  assert.equal(network.mock.callCount(), 1)
  await assert.rejects(staff(), { status: 401 })
  assert.equal(network.mock.callCount(), 2)
  await client()
  assert.equal(network.mock.callCount(), 3)
})

afterEach(async () => {
  globalThis.fetch = api.fetch
  await authService.logout()
  globalThis.fetch = originalFetch
  localStorage.clear()
})

test('sample courses are public and students can get published tests offline', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', api.fetch)
  assert.ok((await courseApi.getPublicCourses()).length > 0)
  await assert.rejects(testApi.getTests(), /đăng nhập/)
  await signIn()
  assert.ok((await testApi.getTests()).length > 0)
  assert.equal(network.mock.callCount(), 1)
  assert.deepEqual(api.calls, ['/api/v1/auth/refresh'])
})

test('Test 1 of 2026 plays one local track per question for the first 20 questions', async () => {
  await signIn()
  const exam = await testApi.getTestBySlug('toeic-test-01-2026')
  const parts = exam.parts.slice(0, 2)
  assert.deepEqual(parts.map(p => p.questionCount), [6, 14])
  assert.equal(exam.totalQuestions, exam.parts.reduce((sum, p) => sum + p.questionCount, 0))
  const questions = parts.flatMap(p => p.questionGroups.flatMap(group => group.questions))
  const attempt = await attemptApi.startAttempt({
    testId: exam.id, practiceMode: 'custom_parts', selectedParts: [1, 2], selectedDuration: 15,
  })
  assert.equal(Object.keys(attempt.audioStates).length, 20)
  for (const [index, q] of questions.entries()) {
    assert.equal(q.questionNumber, index + 1)
    assert.equal(q.options.length, index < 6 ? 4 : 3)
    assert.equal(attempt.audioStates[q.id].status, 'NOT_PLAYED')
    assert.ok(statSync(new URL('../public' + q.audioUrl, import.meta.url)).size > 0)
    if (index < 6) assert.ok(statSync(new URL('../public' + q.imageUrl, import.meta.url)).size > 0)
    await attemptApi.updateAudioStatus(attempt.id, q.id, 'PLAYING')
    const saved = await attemptApi.updateAudioStatus(attempt.id, q.id, 'LOCKED')
    assert.equal(saved.audioStates[q.id].status, 'LOCKED')
  }
  assert.equal(new Set(questions.map(q => q.audioUrl)).size, 20)
  const other = await testApi.getTestBySlug('toeic-test-02-2026')
  assert.ok(!JSON.stringify(other).includes('/audio/tests/2026-01/'))
})

test('a managed test hidden by staff stays out of the local public catalog', async () => {
  await signIn()
  const [example] = await testApi.getTests()
  assert.ok(example)
  const key = 'ec_demo_public_tests'
  try {
    localStorage.setItem(key, JSON.stringify({ managed: [{ id: example.id, slug: example.slug }], published: [] }))
    assert.equal(await testApi.getTestBySlug(example.slug), null)
    assert.ok((await testApi.getTests()).every(test => test.id !== example.id))
  } finally {
    localStorage.removeItem(key)
  }
})

test('guests cannot create attempts or recover legacy anonymous work', async () => {
  const guest = {
    id: 'old', studentId: 'guest', testId: 't1', testSlug: 'slug', testTitle: 'Test',
    status: 'in_progress', startedAt: '', deadlineAt: '', selectedParts: [1], answers: {},
  }
  localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify({ old: guest }))
  await assert.rejects(attemptApi.startAttempt({ testId: 't1' }), /đăng nhập/)
  assert.throws(() => attemptStorageService.createNewAttempt({}, {}), /đăng nhập/)
  assert.equal(await attemptApi.getAttemptById('old'), null)
  assert.equal(await attemptApi.findInProgressAttemptByTestSlug('slug'), null)
  await assert.rejects(attemptApi.saveAttemptProgress('old', { answers: {} }))
  await assert.rejects(attemptApi.submitAttempt('old'))
  assert.deepEqual(await historyApi.getHistory(), [])
  await signIn()
  assert.equal(await historyApi.getHistoryDetail('old'), null)
})

test('a student without a course can take a test but cannot access another account or course data', async () => {
  await signIn()
  const student = { ...authSessionStore.getCurrentUser(), id: 'new-student' }
  localStorage.setItem(DEMO_STUDENT_ACCOUNTS_KEY, JSON.stringify([{ user: student }]))
  await signIn(student.id)
  assert.equal((await studentPortalRepository.getPortalDataset(student.id)).hasEnrollment, false)
  await assert.rejects(studentPortalRepository.getPortalDataset(demoStudentIdentity.id), /quyền/)
  await assert.rejects(studentPortalRepository.submitDemoScore(student.id, {}), /ghi danh/)
  const [exam] = await testApi.getTests()
  const payload = { testId: exam.id, testSlug: exam.slug, practiceMode: 'custom_parts', selectedParts: [5], selectedDuration: 10 }
  const attempt = await attemptApi.startAttempt(payload)
  assert.equal(attempt.studentId, student.id)
  assert.equal((await attemptApi.findInProgressAttemptByTestSlug(exam.slug)).id, attempt.id)
  await signIn()
  assert.equal(await attemptApi.getAttemptById(attempt.id), null)
  assert.equal(await attemptApi.findInProgressAttemptByTestSlug(exam.slug, student.id), null)
  await assert.rejects(attemptApi.submitAttempt(attempt.id))
  const otherAttempt = await attemptApi.startAttempt(payload)
  await signIn(student.id)
  const result = await attemptApi.submitAttempt(attempt.id)
  assert.equal(result.attemptId, attempt.id)
  assert.deepEqual((await historyApi.getHistory()).map(item => item.attempt.id), [attempt.id])
  await signIn()
  assert.equal(await attemptApi.getAttemptResult(attempt.id), null)
  assert.equal(await historyApi.getHistoryDetail(attempt.id), null)
  assert.equal((await attemptApi.getAttemptById(otherAttempt.id)).studentId, demoStudentIdentity.id)
})
