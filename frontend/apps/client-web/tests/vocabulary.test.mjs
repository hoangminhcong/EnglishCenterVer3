import assert from 'node:assert/strict'
import test, { afterEach, beforeEach } from 'node:test'
import { authFixture, testStudent } from './auth-api-fixture.mjs'
import { authService } from '../src/features/auth/services/authService.ts'
import { createGardenRepository, currentStreak } from '../src/features/vocabulary/gardenRepository.ts'
import { flowerStage } from '../src/features/vocabulary/flowers.js'

const originalFetch = globalThis.fetch
const base = '/api/v1/students/me/vocabulary'
const garden = createGardenRepository()
let api
let requests

beforeEach(async () => {
  api = authFixture()
  requests = []
  globalThis.fetch = async (url, options) => {
    const { pathname } = new URL(url)
    if (!pathname.startsWith(base)) return api.fetch(url, options)
    assert.equal(options.headers.Authorization, 'Bearer test-access')
    const expected = requests.shift()
    assert.ok(expected, 'Unexpected ' + pathname)
    assert.equal(options.method + ' ' + pathname.slice(base.length), expected.route)
    assert.deepEqual(options.body && JSON.parse(options.body), expected.body)
    return expected.result === undefined
      ? new Response(null, { status: 204 })
      : Response.json(expected.result)
  }
  api.signIn()
  await authService.restoreSession()
})

afterEach(async () => {
  try {
    await authService.logout()
    assert.deepEqual(requests, [])
  } finally {
    globalThis.fetch = originalFetch
    localStorage.clear()
  }
})

test('garden covers follow the title or explicit choice and changes use server IDs', async () => {
  localStorage.setItem('ec:vocabulary:garden:v1:' + testStudent.id, JSON.stringify({ courses: [{ id: 'stale' }] }))
  for (const [title, image, choice] of [
    ['TOEIC', 'flower-bed'], ['Giao tiếp', 'flower-shelf'], ['IELTS', 'seedling'], ['IELTS', 'flower-bed', 'flower-bed'],
  ]) {
    requests.push({ route: 'POST /courses', body: { title, image }, result: { id: 'course-1' } })
    assert.equal(await garden.createCourse(' ' + title + ' ', choice), 'course-1')
  }
  const course = { id: 'course-1', title: 'Tiếng Anh', image: 'seedling', pots: [] }
  requests.push(
    { route: 'PATCH /courses/course-1', body: { title: course.title } },
    { route: 'GET /library', result: { courses: [course], activity: null } },
    { route: 'DELETE /courses/course-1' },
    { route: 'GET /library', result: { courses: [], activity: null } },
  )
  await garden.rename('course', course.id, ' Tiếng Anh ')
  assert.deepEqual(await garden.listCourses(), [course])
  await garden.remove('course', course.id)
  assert.deepEqual(await createGardenRepository().listCourses(), [])
})

test('new pots submit clean words and display the design assigned by the backend', async () => {
  const entries = [{ en: 'flower', vi: 'hoa', pos: 'n', ipa: '', synonyms: '', clue: '' }]
  const pot = { id: 'p1', title: 'Hoa', plantDesign: 'lavender' }
  requests.push(
    { route: 'POST /courses/c1/pots', body: { title: 'Hoa', entries }, result: pot },
    { route: 'GET /library', result: { courses: [{ id: 'c1', pots: [pot] }] } },
    { route: 'PATCH /pots/p1', body: { title: 'Hoa mới' } },
    { route: 'DELETE /pots/p1' },
  )
  await assert.rejects(garden.createPot('c1', 'Hoa', [{ en: 'flower', vi: ' ' }]), /nghĩa tiếng Việt/)
  const id = await garden.createPot('c1', ' Hoa ', [{ en: ' flower ', vi: 'hoa', pos: ' n ' }])
  assert.equal(id, 'p1')
  assert.deepEqual((await garden.listCourses())[0].pots, [pot])
  await garden.rename('pot', id, 'Hoa mới')
  await garden.remove('pot', id)
})

test('library follows the active session even when a previous student ID is supplied', async () => {
  const first = { courses: [{ id: 'c1', pots: [] }], activity: null }
  const second = { courses: [], activity: null }
  requests.push({ route: 'GET /library', result: first }, { route: 'GET /library', result: second })
  assert.deepEqual(await garden.getLibrary(), first)
  await authService.logout()
  await assert.rejects(garden.getLibrary(), { status: 401 })
  api.signIn('student-2')
  await authService.restoreSession()
  assert.deepEqual(await createGardenRepository(testStudent.id).getLibrary(), second)
})

test('speed retries keep the attempt ID and flowering follows server progress and schedule', async () => {
  const completedAt = '2026-12-11T17:05:00.000Z'
  const now = Date.parse(completedAt)
  const pot = { id: 'p1', total: 5, bloomed: 5, best: 1000, reviewWins: 2, nextWitherAt: null }
  const win = { route: 'POST /pots/p1/speed-reviews',
    body: { attemptId: 'win-1', score: 1000, answeredCount: 5, completedAt }, result: { pot } }
  requests.push(win, win,
    { route: 'PATCH /pots/p1/schedule', body: { nextWitherAt: completedAt }, result: { ...pot, nextWitherAt: completedAt } },
    { route: win.route, body: { ...win.body, score: 800, attemptId: 'win-2' }, result: { pot: { ...pot, reviewWins: 3 } } },
  )
  await garden.saveSpeed('p1', 0, 0, 'empty', now)
  const retry = () => garden.saveSpeed('p1', 1000, 5, 'win-1', now)
  const [first, repeated] = await Promise.all([retry(), retry()])
  assert.deepEqual(first, repeated)
  assert.equal(flowerStage(first.pot, now), 6)
  assert.equal(flowerStage(await garden.reschedule('p1', completedAt), now), 7)
  const revived = await garden.saveSpeed('p1', 800, 5, 'win-2', now)
  assert.equal(revived.pot.best, 1000)
  assert.equal(revived.pot.reviewWins, 3)
  assert.equal(flowerStage(revived.pot, now), 6)
})

test('rounds send word IDs and UTC timestamps and use the returned Vietnam calendar day for streaks', async () => {
  const completedAt = '2026-12-11T16:55:00.000Z'
  const afterMidnight = '2026-12-11T17:05:00.000Z'
  const activity = { day: '2026-12-12', streak: 2 }
  requests.push(
    { route: 'GET /pots/p1/words', result: [{ id: 'w1' }, { id: 'w2' }] },
    { route: 'POST /pots/p1/study-rounds', body: { round: 1, wordIds: ['w1', 'w2'], completedAt },
      result: { pot: { learnedSteps: 15 }, activity: { day: '2026-12-11', streak: 1 } } },
    { route: 'POST /activity', body: { completedAt: afterMidnight }, result: activity },
    { route: 'GET /library', result: { courses: [], activity } },
  )
  const ids = (await garden.listWords('p1')).map(word => word.id)
  const result = await garden.saveRound('p1', 1, ids, Date.parse(completedAt))
  assert.equal(result.pot.learnedSteps, 15)
  assert.equal(result.activity.streak, 1)
  assert.deepEqual(await garden.recordPractice(Date.parse(afterMidnight)), activity)
  const updated = await garden.getLibrary()
  assert.equal(currentStreak(null, '2026-12-11'), 0)
  assert.equal(currentStreak(updated.activity, '2026-12-12'), 2)
  assert.equal(currentStreak(updated.activity, '2026-12-13'), 2)
  assert.equal(currentStreak(updated.activity, '2026-12-14'), 0)
})
