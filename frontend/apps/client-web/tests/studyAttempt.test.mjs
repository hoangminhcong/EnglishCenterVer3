import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Window } from 'happy-dom'

test('a background update preserves the displayed questions and submits the revision the learner answered', async t => {
  const browser = new Window({ url: 'http://localhost:5173' })
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'localStorage', 'sessionStorage']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { act, createElement } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { createMemoryRouter, RouterProvider } = await import('react-router-dom')
  const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
  const { default: StudyExercisePage } = await import('../src/features/study-zone/pages/StudyExercisePage.tsx')
  const { studyZoneApi } = await import('../src/features/study-zone/api/studyZoneApi.ts')
  const { CLIENT_QUERY_KEYS } = await import('../src/services/api/queryKeys.ts')
  const exercise = {
    id: 'practice', revision: 'v1', title: 'Practice', category: 'grammar', subtitle: '', instructions: '',
    questions: [{ id: 'q1', questionText: 'Original prompt', options: [{ id: 'a', label: 'A', text: 'Answer' }] }],
  }
  t.mock.method(studyZoneApi, 'getExerciseById', async () => exercise)
  const submit = t.mock.method(studyZoneApi, 'submitExercise', async () => { throw new Error('Đề đã thay đổi') })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter([{ path: '/practice/:exerciseId', element: createElement(StudyExercisePage) }], {
    initialEntries: ['/practice/practice'],
  })
  const root = createRoot(document.body)
  const click = async label => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent.trim() === label)
    assert.ok(button, label)
    await act(async () => button.click())
  }
  try {
    await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router }))))
    for (let i = 0; i < 50 && !document.querySelector('[role=radio]'); i++) await act(async () => delay(10))
    const option = document.querySelector('[role=radio]')
    assert.ok(option)
    await act(async () => option.click())
    await act(async () => {
      client.setQueryData(CLIENT_QUERY_KEYS.studyZone.exercise(exercise.id), {
        ...exercise, revision: 'v2', questions: [{ ...exercise.questions[0], questionText: 'Revised prompt' }],
      })
      await delay(15)
    })
    assert.match(document.body.textContent, /Original prompt/)
    assert.doesNotMatch(document.body.textContent, /Revised prompt/)
    await click('NỘP BÀI')
    await click('GỬI BÀI NGAY')
    const payload = submit.mock.calls[0].arguments[0]
    assert.equal(payload.revision, 'v1')
    assert.deepEqual(payload.answers, { q1: 'a' })
    assert.match(document.querySelector('[role=dialog]').textContent, /Đề đã thay đổi/)
  } finally {
    await act(async () => root.unmount())
    router.dispose()
    client.clear()
    await browser.happyDOM.close()
  }
})
