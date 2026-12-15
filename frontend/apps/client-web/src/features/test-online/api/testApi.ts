import { mockDelay } from '../../../services/api/mockUtils.ts'
import { authSessionStore } from '@/features/auth/services/authService'
import { mockTests, serverTestAnswerKeys } from '../mocks/testMockData.ts'
import type { ServerTestAnswerKey, Test } from '@/features/test-online/types/test.types'

export interface TestOnlineMockAdapterConfig {
  tests?: Test[]
  answerKeys?: Record<string, ServerTestAnswerKey>
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

let mockTestsStore: Test[] = clone(mockTests)
let mockAnswerKeysStore: Record<string, ServerTestAnswerKey> = clone(serverTestAnswerKeys)

export function configureTestOnlineMockAdapter(config: TestOnlineMockAdapterConfig): void {
  if (config.tests !== undefined) {
    mockTestsStore = clone(config.tests)
  }
  if (config.answerKeys !== undefined) {
    mockAnswerKeysStore = clone(config.answerKeys)
  }
}

export function resetTestOnlineMockAdapter(): void {
  mockTestsStore = clone(mockTests)
  mockAnswerKeysStore = clone(serverTestAnswerKeys)
}

interface PublishedEntry {
  test: Test
  answerKeys: Record<string, ServerTestAnswerKey>
}
type StaffCatalog = { managed: Pick<Test, 'id' | 'slug'>[]; published: PublishedEntry[] }

function staffCatalog(): StaffCatalog {
  const raw = globalThis.localStorage?.getItem('ec_demo_public_tests')
  if (!raw) return { managed: [], published: [] }
  const stored: StaffCatalog | PublishedEntry[] = JSON.parse(raw)
  return Array.isArray(stored) ? { managed: stored.map(entry => entry.test), published: stored } : stored
}

function catalog() {
  const { managed, published } = staffCatalog()
  const remaining = mockTestsStore.filter(test => !managed.some(item => item.id === test.id || item.slug === test.slug))
  const tests = published.map(({ test }) => {
    // The original staff demo publishes a seven-question placeholder for the same sample.
    if (test.id !== 'test-2026-01' || test.totalQuestions !== 7 ||
        !('activeVersionNumber' in test) || test.activeVersionNumber !== 1 ||
        test.parts[0]?.questionGroups[0]?.questions[0]?.id !== 'st-t01-q1') return test
    const sample = mockTestsStore.find(item => item.id === test.id)
    if (!sample) return test
    const listening = sample.parts.filter(part => part.partNumber <= 2)
    const extra = listening.reduce((sum, part) => sum + part.questionCount, 0) - 2
    const rest = test.parts.filter(part => part.partNumber > 2).map(part => ({
      ...part,
      questionGroups: part.questionGroups.map(group => ({
        ...group,
        questions: group.questions.map(q => ({ ...q, questionNumber: q.questionNumber + extra })),
      })),
    }))
    return { ...test, parts: [...listening, ...rest], totalQuestions: test.totalQuestions + extra }
  })
  return [...tests, ...remaining]
}

export function getMockTestAnswerKeys(): Record<string, ServerTestAnswerKey> {
  authSessionStore.requireStudentId()
  return Object.assign(clone(mockAnswerKeysStore), ...staffCatalog().published.map(entry => entry.answerKeys))
}

export const testApi = {
  async getTests(): Promise<Test[]> {
    await mockDelay(120)
    authSessionStore.requireStudentId()
    return clone(catalog().filter((t) => t.status === 'published'))
  },

  async getTestBySlug(slug: string): Promise<Test | null> {
    await mockDelay(120)
    authSessionStore.requireStudentId()
    const catalogSlug = slug === 'ets2026-test1-demo' ? 'toeic-test-01-2026' : slug
    const found = catalog().find((t) => t.slug === catalogSlug && t.status === 'published')
    return found ? clone(found) : null
  },

  async getTestById(testId: string): Promise<Test | null> {
    await mockDelay(60)
    authSessionStore.requireStudentId()
    const found = catalog().find((t) => t.id === testId)
    return found ? clone(found) : null
  },
}
