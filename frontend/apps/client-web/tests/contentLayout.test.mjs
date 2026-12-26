import assert from 'node:assert/strict'
import test from 'node:test'
import { Window } from 'happy-dom'

async function setup(t) {
  const browser = new Window({ url: 'http://localhost:5173' })
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { act, createElement: h } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const root = createRoot(document.body)
  t.after(async () => {
    await act(async () => root.unmount())
    await browser.happyDOM.close()
  })
  return { act, h, render: element => act(async () => root.render(element)) }
}

test('grouped TOEIC prompts stay with their answers even when only one question is visible', async t => {
  const { h, render } = await setup(t)
  const { default: Renderer } = await import('../src/features/test-online/components/TestQuestionRenderer.tsx')
  const questions = [1, 2].map(n => ({
    id: 'q' + n, questionNumber: n, questionText: 'Prompt ' + n,
    options: [{ id: 'a' + n, label: 'A', text: 'Choice ' + n }],
  }))
  for (const partNumber of [3, 4, 6, 7]) {
    for (const [mode, count, singleQuestionId] of [['exam', 1], ['exam', 2], ['review', 2, 'q1']]) {
      await render(h(Renderer, {
        part: { partNumber }, mode, singleQuestionId, answers: {}, flaggedQuestionIds: [],
        group: { id: 'group', partNumber, imageUrl: '/diagram.png', questions: questions.slice(0, count) },
      }))
      const card = document.getElementById('test-question-q1')
      assert.match(card.textContent, /Prompt 1.*Choice 1/)
      assert.equal(document.body.textContent.match(/Prompt 1/g).length, 1)
      assert.equal(card.querySelector('img'), null)
      assert.ok(document.querySelector('figure img'))
      assert.equal(Boolean(document.getElementById('test-question-q2')), count === 2 && !singleQuestionId)
    }
  }
})

test('schedule filters stay mounted and usable while the next schedule loads', async t => {
  const { act, h, render } = await setup(t)
  const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
  const { default: SchedulePage } = await import('../src/features/schedules/pages/SchedulePage.tsx')
  const { scheduleApi } = await import('../src/features/schedules/api/scheduleApi.ts')
  const { CLIENT_QUERY_KEYS } = await import('../src/services/api/queryKeys.ts')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 } } })
  client.setQueryData(CLIENT_QUERY_KEYS.branches.byScope('schedule'), [
    { id: 'a', shortLabel: 'A' }, { id: 'b', shortLabel: 'B' },
  ])
  const schedules = t.mock.method(scheduleApi, 'getPublicSchedules', () => new Promise(() => {}))
  await render(h(QueryClientProvider, { client }, h(SchedulePage)))
  const tab = document.querySelector('[role="tab"][aria-selected="false"]')
  const month = document.querySelector('button[aria-pressed="false"]')
  await act(async () => month.click())
  await act(async () => tab.click())
  assert.equal(schedules.mock.calls.at(-1).arguments[0].branchId, 'b')
  assert.equal(tab.getAttribute('aria-selected'), 'true')
  assert.equal(month.getAttribute('aria-pressed'), 'true')
  assert.ok(tab.isConnected && month.isConnected)
  assert.ok(document.querySelector('[aria-busy="true"] [role="status"]'))
})
