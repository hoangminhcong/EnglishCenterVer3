import { mockDelay } from '../../../services/api/mockUtils.ts'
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

export function getMockTestAnswerKeys(): Record<string, ServerTestAnswerKey> {
  return clone(mockAnswerKeysStore)
}

export const testApi = {
  async getTests(): Promise<Test[]> {
    await mockDelay(120)
    return clone(mockTestsStore.filter((t) => t.status === 'published'))
  },

  async getTestBySlug(slug: string): Promise<Test | null> {
    await mockDelay(120)
    const found = mockTestsStore.find((t) => t.slug === slug && t.status === 'published')
    return found ? clone(found) : null
  },

  async getTestById(testId: string): Promise<Test | null> {
    await mockDelay(60)
    const found = mockTestsStore.find((t) => t.id === testId)
    return found ? clone(found) : null
  },
}
