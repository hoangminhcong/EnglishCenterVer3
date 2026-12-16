import assert from 'node:assert/strict'
import test from 'node:test'
import { createGardenRepository, currentStreak } from '../src/features/vocabulary/gardenRepository.ts'
import { flowerStage } from '../src/features/vocabulary/flowers.js'

test('garden covers alternate by position for new and saved gardens', async () => {
  const studentId = 'garden-cover-learner'
  const garden = createGardenRepository(studentId)
  localStorage.setItem('ec:vocabulary:garden:v1:' + studentId, JSON.stringify({
    nextId: 31,
    courses: [
      { id: 1, title: 'Từ vựng TOEIC', image: 'flower-bed', pots: [] },
      { id: 14, title: 'Từ vựng Giao tiếp', image: 'flower-shelf', pots: [] },
      { id: 26, title: 'HTHT', image: 'flower-shelf', pots: [] },
      { id: 30, title: 'Hello', pots: [] },
    ],
  }))
  const fifth = await garden.createCourse('Từ vựng công sở')
  const pot = await garden.createPot(fifth, 'Lịch hẹn', [{ en: 'appointment', vi: 'cuộc hẹn', pos: 'n', ipa: '/əˈpɔɪntmənt/' }])
  const sixth = await garden.createCourse('Từ vựng du lịch')
  await garden.rename('course', fifth, 'Vườn mới')
  const { courses } = await createGardenRepository(studentId).getLibrary()
  assert.deepEqual(courses.map(c => [c.id, c.image]), [
    [1, 'flower-bed'], [14, 'flower-shelf'], [26, 'flower-bed'],
    [30, 'flower-shelf'], [fifth, 'flower-bed'], [sixth, 'flower-shelf'],
  ])
  assert.equal(courses[4].title, 'Vườn mới')
  assert.equal(courses[4].pots[0].id, pot)
  await garden.remove('course', 14)
  assert.deepEqual((await garden.listCourses()).map(c => c.image), [
    'flower-bed', 'flower-shelf', 'flower-bed', 'flower-shelf', 'flower-bed',
  ])
})

test('new pots save a randomly drawn design while older pots keep their tulips', async (t) => {
  const studentId = 'garden-plant-design'
  const garden = createGardenRepository(studentId)
  const [starter] = await garden.listCourses()
  assert.deepEqual(starter.pots.map(pot => pot.plantDesign), ['tulip-amber', 'tulip-coral'])

  const draws = [0.45, 0.6, 0.99]
  t.mock.method(Math, 'random', () => draws.shift())
  const courseId = await garden.createCourse('Vườn hoa')
  const words = [{ en: 'flower', vi: 'hoa', pos: 'n', ipa: '/ˈflaʊər/' }]
  const bluebell = await garden.createPot(courseId, 'Hoa chuông', words)
  const lavender = await garden.createPot(courseId, 'Oải hương', words)
  const cactus = await garden.createPot(courseId, 'Xương rồng', words)
  assert.deepEqual((await garden.listCourses())[1].pots.map(pot => pot.plantDesign), ['bluebell', 'lavender', 'cactus'])

  await garden.remove('pot', bluebell)
  await garden.rename('pot', lavender, 'Nhánh oải hương')
  const courses = await createGardenRepository(studentId).listCourses()
  assert.deepEqual(courses[0].pots.map(pot => pot.plantDesign), ['tulip-amber', 'tulip-coral'])
  assert.deepEqual(courses[1].pots.map(pot => [pot.id, pot.plantDesign]), [
    [lavender, 'lavender'], [cactus, 'cactus'],
  ])
  assert.deepEqual(draws, [])
})

test('rounds persist per student and deleting the sample library does not reseed it', async () => {
  const first = createGardenRepository('garden-learner-a')
  const second = createGardenRepository('garden-learner-b')
  const [course] = await first.listCourses()
  const { id } = course.pots[0]
  const ids = (await first.listWords(id)).map(w => w.id)
  await assert.rejects(first.saveRound(id, 2, ids))
  await first.saveRound(id, 1, ids)
  await first.saveRound(id, 2, ids)
  await first.saveRound(id, 1, ids)
  assert.ok((await createGardenRepository('garden-learner-a').listWords(id)).every(w => w.level === 6))
  assert.ok((await second.listWords(id)).every(w => w.level === 0))
  await first.remove('course', course.id)
  assert.deepEqual(await first.listCourses(), [])
  assert.equal((await second.listCourses())[0].pots.length, 2)
})

test('a retried speed win blooms once and a new win revives a wilted pot', async () => {
  const garden = createGardenRepository('garden-reviewer')
  const { id } = (await garden.listCourses())[0].pots[1]
  const status = async () => (await garden.listCourses())[0].pots.find(p => p.id === id)
  await Promise.all([garden.saveSpeed(id, 1000, 5, 'win-1'), garden.saveSpeed(id, 1000, 5, 'win-1')])
  assert.equal((await status()).reviewWins, 2)
  assert.equal(flowerStage(await status(), Date.now()), 6)
  await garden.reschedule(id, new Date(Date.now() - 60000).toISOString())
  assert.equal(flowerStage(await status(), Date.now()), 7)
  await garden.saveSpeed(id, 800, 5, 'win-2')
  const pot = await status()
  assert.equal(pot.best, 1000)
  assert.equal(pot.reviewWins, 3)
  assert.equal(flowerStage(pot, Date.now()), 6)
})

test('library progress follows completed rounds and streaks use Vietnam calendar days', async () => {
  const garden = createGardenRepository('garden-library-stats')
  const initial = await garden.getLibrary()
  assert.equal(currentStreak(initial.activity, '2026-12-11'), 0)
  const [first, second] = initial.courses[0].pots
  assert.equal(first.learnedSteps + second.learnedSteps, 30)
  const ids = (await garden.listWords(first.id)).map(word => word.id)
  await garden.saveRound(first.id, 1, ids, Date.parse('2026-12-11T16:55:00Z'))
  await garden.recordPractice(Date.parse('2026-12-11T16:58:00Z'))
  assert.equal((await garden.getLibrary()).activity.streak, 1)
  await garden.saveSpeed(second.id, 1000, 5, 'evening', Date.parse('2026-12-11T17:05:00Z'))
  const updated = await garden.getLibrary()
  assert.equal(updated.courses[0].pots[0].learnedSteps, 15)
  assert.deepEqual(updated.activity, { day: '2026-12-12', streak: 2 })
  assert.equal(currentStreak(updated.activity, '2026-12-13'), 2)
  assert.equal(currentStreak(updated.activity, '2026-12-14'), 0)
  await garden.recordPractice(Date.parse('2026-12-14T02:00:00Z'))
  assert.equal((await garden.getLibrary()).activity.streak, 1)
})
