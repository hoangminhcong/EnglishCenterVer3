import assert from 'node:assert/strict'
import test from 'node:test'
import { testAuthoringApi } from '../src/features/learning/api/testAuthoringApi.ts'
import { coursesApi } from '../src/features/courses/api/coursesApi.ts'
import { authService } from '../src/features/auth/services/authService.ts'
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
