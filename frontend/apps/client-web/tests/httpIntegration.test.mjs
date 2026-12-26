import { authFixture, testStudent } from './auth-api-fixture.mjs'
import assert from 'node:assert/strict'
import test, { afterEach, beforeEach } from 'node:test'
import { createSessionRefresher } from '@english-center/api-client'
import { authService, authSessionStore } from '../src/features/auth/services/authService.ts'
import { consultationApi } from '../src/features/consultation/api/consultationApi.ts'
import { courseApi } from '../src/features/courses/api/courseApi.ts'
import { studentPortalRepository } from '../src/features/student-portal/repositories/studentPortal.repository.ts'
import { attemptApi } from '../src/features/test-online/api/attemptApi.ts'
import { historyApi } from '../src/features/test-online/api/historyApi.ts'
import { testApi } from '../src/features/test-online/api/testApi.ts'

const originalFetch = globalThis.fetch
let api
beforeEach(() => {
  api = authFixture()
  globalThis.fetch = api.fetch
})

async function signIn(id = testStudent.id) {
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

const exam = { id: 't1', slug: 'toeic-1', title: 'TOEIC', durationMinutes: 120, totalQuestions: 20 }
const notFound = () => Response.json({ code: 'NOT_FOUND' }, { status: 404 })

function handleRequests(handle) {
  globalThis.fetch = async (url, options) => {
    const { pathname, search } = new URL(url)
    if (pathname.startsWith('/api/v1/auth/') || pathname === '/api/v1/students/me/portal-overview') {
      return api.fetch(url, options)
    }
    assert.ok(pathname.startsWith('/api/v1/'))
    const path = pathname.slice('/api/v1'.length)
    if (path === '/public/courses') assert.equal(options.headers.Authorization, undefined)
    else assert.equal(options.headers.Authorization, 'Bearer test-access')
    return handle(options.method + ' ' + path + search, options.body && JSON.parse(options.body), options)
  }
}

test('web consultation sends the student session only when signed in', async () => {
  const request = { fullName: 'Guest', phone: '0912345678', courseName: 'Foundation' }
  const tokens = []
  globalThis.fetch = async (url, options) => {
    if (new URL(url).pathname === '/api/v1/public/consultations') tokens.push(options.headers.Authorization)
    return api.fetch(url, options)
  }
  await consultationApi.submit(request)
  await signIn()
  await consultationApi.submit(request)
  assert.deepEqual(tokens, [undefined, 'Bearer test-access'])
})

test('studying checks every enrollment and excludes completed classes even with course history', async () => {
  await signIn()
  api.setEnrolled(true)
  let enrollments = [{ academicStatus: 'COMPLETED' }, { academicStatus: 'ON_HOLD' }]
  globalThis.fetch = async (url, options) => {
    const response = await api.fetch(url, options)
    if (!new URL(url).pathname.endsWith('/portal-overview')) return response
    return Response.json({ ...await response.json(), enrollments })
  }
  const read = () => studentPortalRepository.getPortalDataset(testStudent.id)
  assert.equal((await read()).studying, false)
  enrollments.push({ academicStatus: 'STUDYING', studying: true })
  assert.equal((await read()).studying, true)
  enrollments = [{ academicStatus: 'STUDYING', studying: false }]
  assert.equal((await read()).studying, false)
  enrollments = [{ academicStatus: 'STUDYING' }]
  assert.equal((await read()).studying, true)
})

test('course cards load public media without login while the exam catalog requires a session', async () => {
  const thumbnailUrl = '/api/v1/public/media/course-image'
  handleRequests(route => {
    if (route === 'GET /public/courses') return Response.json([{ id: 'fd', status: 'ACTIVE', thumbnailUrl }])
    assert.equal(route, 'GET /public/tests')
    return Response.json([exam])
  })
  const [course] = await courseApi.getPublicCourses()
  assert.equal(course.thumbnail, thumbnailUrl)
  assert.equal(course.image, thumbnailUrl)
  assert.deepEqual(api.calls, [])
  await assert.rejects(testApi.getTests(), { status: 401 })
  await signIn()
  const [published] = await testApi.getTests()
  assert.equal(published.id, exam.id)
  assert.equal(published.duration, exam.durationMinutes)
})

test('listening media and the 20 independent playback states come from the server', async () => {
  await signIn()
  const media = '/api/v1/public/media/'
  const parts = [6, 14].map((questionCount, index) => ({
    partNumber: index + 1, section: 'listening', questionCount,
    questionGroups: Array.from({ length: questionCount }, (_, i) => {
      const n = i + 1 + index * 6
      return { id: 'g' + n, questions: [{
        id: 'q' + n, questionNumber: n, audioUrl: media + 'audio-' + n,
        imageUrl: index === 0 ? media + 'image-' + n : null,
        options: (index ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']).map(label => ({ label })),
      }] }
    }),
  }))
  const audioStates = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['q' + (i + 1), { status: 'NOT_PLAYED' }]))
  const attempt = { id: 'a1', studentId: testStudent.id, testId: exam.id, audioStates }
  const updates = []
  handleRequests((route, body) => {
    if (route === 'GET /public/tests/toeic-1') return Response.json({ ...exam, parts })
    if (route === 'POST /public/test-attempts/start') {
      assert.deepEqual(body, { testId: exam.id, practiceMode: 'custom_parts', selectedParts: [1, 2], selectedDurationMinutes: 15 })
      return Response.json({ ...attempt, ...body })
    }
    assert.equal(route, 'PATCH /public/test-attempts/a1/progress')
    updates.push(body)
    Object.assign(audioStates, body.audioStates)
    return Response.json(attempt)
  })
  const detail = await testApi.getTestBySlug(exam.slug)
  assert.deepEqual(detail.parts.map(p => p.questionCount), [6, 14])
  const questions = detail.parts.flatMap(p => p.questionGroups.flatMap(g => g.questions))
  assert.equal(questions.length, detail.totalQuestions)
  const started = await attemptApi.startAttempt({
    testId: detail.id, practiceMode: 'custom_parts', selectedParts: [1, 2], selectedDuration: 15,
  })
  assert.equal(started.selectedDuration, 15)
  assert.equal(Object.keys(started.audioStates).length, 20)
  for (const [index, q] of questions.entries()) {
    assert.equal(q.questionNumber, index + 1)
    assert.equal(q.options.length, index < 6 ? 4 : 3)
    assert.equal(q.audioUrl, media + 'audio-' + (index + 1))
    assert.equal(q.imageUrl, index < 6 ? media + 'image-' + (index + 1) : undefined)
    assert.equal(started.audioStates[q.id].status, 'NOT_PLAYED')
    for (const status of ['PLAYING', 'LOCKED']) {
      const saved = await attemptApi.updateAudioStatus(started.id, q.id, status)
      assert.deepEqual(updates.at(-1), { audioStates: { [q.id]: { audioGroupId: q.id, status } } })
      assert.equal(saved.audioStates[q.id].status, status)
    }
  }
  assert.equal(updates.length, 40)
  handleRequests((route, patch, options) => {
    assert.equal(route, 'PATCH /public/test-attempts/a1/progress')
    assert.equal(options.keepalive, true)
    assert.deepEqual(patch, { pauseForReload: true, currentQuestionId: questions[0].id })
    return Response.json({ ...attempt, timerPausedAt: '2026-12-22T10:59:20Z', currentQuestionId: patch.currentQuestionId })
  })
  const paused = await attemptApi.pauseForReload(started.id, questions[0].id)
  assert.equal(paused.timerPausedAt, '2026-12-22T10:59:20Z')
  assert.equal(paused.currentQuestionId, questions[0].id)
})

test('an unpublished exam cannot reappear from a stale browser catalog', async () => {
  await signIn()
  localStorage.setItem('ec_demo_public_tests', JSON.stringify({ published: [exam] }))
  handleRequests(route => {
    if (route === 'GET /public/tests') return Response.json([])
    assert.equal(route, 'GET /public/tests/toeic-1')
    return notFound()
  })
  assert.equal(await testApi.getTestBySlug(exam.slug), null)
  assert.deepEqual(await testApi.getTests(), [])
})

test('guests cannot start, resume, change or read attempts or history', async () => {
  localStorage.setItem('ec_toeic_test_attempts_v3', JSON.stringify({ old: { id: 'old', studentId: 'guest' } }))
  for (const request of [
    () => attemptApi.startAttempt({ testId: exam.id }),
    () => attemptApi.getAttemptById('old'),
    () => attemptApi.findInProgressAttemptByTestSlug(exam.slug),
    () => attemptApi.saveAttemptProgress('old', { answers: {} }),
    () => attemptApi.submitAttempt('old'),
    () => historyApi.getHistory(),
    () => historyApi.getHistoryDetail('old'),
  ]) await assert.rejects(request, { status: 401 })
  assert.ok(api.calls.every(path => path === '/api/v1/auth/refresh'))
})

test('an unenrolled student can take an exam and other accounts cannot recover that attempt', async () => {
  const studentId = 'new-student'
  const attempt = { id: 'a2', studentId, testId: exam.id, testSlug: exam.slug }
  const result = { attemptId: attempt.id, testId: exam.id }
  const denied = () => Response.json({ code: 'FORBIDDEN' }, { status: 403 })
  handleRequests((route, body) => {
    const owner = authSessionStore.requireStudentId() === studentId
    switch (route) {
      case 'POST /assignments/hw/submissions':
        assert.deepEqual(body, { demoLcScore: 200, demoRcScore: 250, version: 1 })
        return denied()
      case 'POST /public/test-attempts/start':
        assert.deepEqual(body, { testId: exam.id, practiceMode: 'custom_parts', selectedParts: [5], selectedDurationMinutes: 10 })
        return Response.json(attempt)
      case 'GET /public/test-attempts/in-progress?testSlug=toeic-1':
        return Response.json({ attempt: owner ? attempt : null })
      case 'POST /public/test-attempts/a2/submit':
        assert.deepEqual(body, { reason: 'submitted' })
        return owner ? Response.json(result) : denied()
      case 'GET /public/test-history':
        return Response.json(owner ? [{ attempt, result, attemptSequenceNumber: 1 }] : [])
      case 'GET /public/test-history/a2':
        return owner ? Response.json({ attempt, result }) : notFound()
      case 'GET /public/test-attempts/a2':
        return owner ? Response.json(attempt) : notFound()
      case 'GET /public/test-attempts/a2/result':
        return owner ? Response.json(result) : notFound()
      default: assert.fail(route)
    }
  })
  await signIn(studentId)
  assert.equal((await studentPortalRepository.getPortalDataset(studentId)).hasEnrollment, false)
  await assert.rejects(studentPortalRepository.getPortalDataset(testStudent.id), /quyền/)
  await assert.rejects(studentPortalRepository.getTuitionOverview(studentId), /ghi danh/)
  await assert.rejects(studentPortalRepository.submitDemoScore(studentId, {
    assignmentId: 'hw', lcScore: 200, rcScore: 250, version: 1,
  }), { status: 403 })
  const started = await attemptApi.startAttempt({
    testId: exam.id, practiceMode: 'custom_parts', selectedParts: [5], selectedDuration: 10,
  })
  assert.equal(started.studentId, studentId)
  assert.equal((await attemptApi.findInProgressAttemptByTestSlug(exam.slug)).id, attempt.id)
  await authService.logout()
  await signIn()
  assert.equal(await attemptApi.getAttemptById(attempt.id), null)
  assert.equal(await attemptApi.findInProgressAttemptByTestSlug(exam.slug), null)
  await assert.rejects(attemptApi.submitAttempt(attempt.id), { status: 403 })
  assert.equal(await attemptApi.getAttemptResult(attempt.id), null)
  assert.equal(await historyApi.getHistoryDetail(attempt.id), null)
  assert.deepEqual(await historyApi.getHistory(), [])
  await authService.logout()
  await signIn(studentId)
  assert.equal((await attemptApi.submitAttempt(attempt.id)).attemptId, attempt.id)
  assert.deepEqual((await historyApi.getHistory()).map(item => item.attempt.id), [attempt.id])
  assert.equal((await historyApi.getHistoryDetail(attempt.id)).attempt.studentId, studentId)
})
