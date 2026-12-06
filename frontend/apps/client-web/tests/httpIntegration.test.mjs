import assert from 'node:assert/strict'
import test from 'node:test'
import { courseApi } from '../src/features/courses/api/courseApi.ts'
import { testApi } from '../src/features/test-online/api/testApi.ts'
test('sample courses and published tests are available offline', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected network request') })
  assert.ok((await courseApi.getPublicCourses()).length > 0)
  assert.ok((await testApi.getTests()).length > 0)
  assert.equal(network.mock.callCount(), 0)
})

test('a managed test hidden by staff stays out of the local public catalog', async () => {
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
