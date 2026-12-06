import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Window } from 'happy-dom'

test('reopening a withdrawn article never displays its cached title or attachment while revalidating', async (t) => {
  const browser = new Window({ url: 'http://localhost:5173' })
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true

  const { act, createElement } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { QueryClientProvider, QueryClient } = await import('@tanstack/react-query')
  const { usePublicArticleDetail } = await import('../src/features/articles/hooks/useArticles.ts')
  const { articleApi } = await import('../src/features/articles/api/articleApi.ts')
  const { CLIENT_QUERY_KEYS } = await import('../src/services/api/queryKeys.ts')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 60_000 } } })
  const slug = 'practice', category = 'exam-review'
  client.setQueryData(CLIENT_QUERY_KEYS.articles.detail(category, slug), {
    title: 'Old title', attachments: [{ url: '/old.pdf' }],
  })
  let reply
  const pending = new Promise(resolve => { reply = resolve })
  const request = t.mock.method(articleApi, 'getPublicArticleBySlug', () => pending)

  function Reader() {
    const { data, loading } = usePublicArticleDetail(slug, category)
    if (loading) return 'Loading'
    return data ? createElement('a', { href: data.attachments[0].url }, data.title) : 'Withdrawn'
  }

  const root = createRoot(browser.document.body)
  try {
    await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(Reader))))
    assert.equal(request.mock.callCount(), 1)
    assert.equal(browser.document.body.textContent, 'Loading')
    assert.equal(browser.document.querySelector('a'), null)
    await act(async () => reply(null))
    for (let i = 0; i < 50 && browser.document.body.textContent === 'Loading'; i++) {
      await act(async () => delay(10))
    }
    assert.equal(browser.document.body.textContent, 'Withdrawn')
    assert.equal(browser.document.querySelector('a'), null)
  } finally {
    await act(async () => root.unmount())
    client.clear()
    await browser.happyDOM.close()
  }
})
