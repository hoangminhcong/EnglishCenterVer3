import { clientRequest } from '@/features/auth/services/authService'
import { mapApiTestDetail, type ApiPublicTestDetail } from './testApi'
import {
  mapApiAttempt,
  mapApiResult,
  type ApiAttemptDto,
  type ApiResultDto,
} from './attemptApi'
import type {
  Test,
  TestAttempt,
  TestAttemptResult,
  TestHistoryFilterParams,
} from '@/features/test-online/types/test.types'
import { matchText } from '@/utils/format'

export interface TestHistoryRecord {
  attempt: TestAttempt
  result: TestAttemptResult | null
  attemptSequenceNumber: number
}

export interface TestHistoryDetailPayload {
  attempt: TestAttempt
  result: TestAttemptResult | null
  test: Test | null
}

interface ApiHistoryRecordDto {
  attempt: ApiAttemptDto
  result: ApiResultDto | null
  attemptSequenceNumber: number
}

interface ApiHistoryDetailDto {
  attempt: ApiAttemptDto
  result: ApiResultDto | null
  test: ApiPublicTestDetail | null
}

function isNotFoundError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'status' in err && (err as { status?: unknown }).status === 404
}

export const historyApi = {
  async getHistory(params?: TestHistoryFilterParams): Promise<TestHistoryRecord[]> {
    const items = await clientRequest<ApiHistoryRecordDto[]>('GET', '/public/test-history', undefined, {
      params: {
        testSlug: params?.testSlug || undefined,
        status: params?.status && params.status !== 'all' ? params.status : undefined,
        fromDate: params?.fromDate || undefined,
        toDate: params?.toDate || undefined,
        sortOrder: params?.sortOrder || undefined,
      },
    })
    const mapped: TestHistoryRecord[] = items.map((item) => ({
      attempt: mapApiAttempt(item.attempt),
      result: item.result ? mapApiResult(item.result) : null,
      attemptSequenceNumber: item.attemptSequenceNumber,
    }))
    if (params?.keyword?.trim()) {
      const kw = params.keyword
      return mapped.filter((item) =>
        matchText(`${item.attempt.id} ${item.attempt.testTitle} ${item.attempt.testCode}`, kw),
      )
    }
    return mapped
  },

  async getHistoryDetail(attemptId: string): Promise<TestHistoryDetailPayload | null> {
    try {
      const detail = await clientRequest<ApiHistoryDetailDto>(
        'GET',
        '/public/test-history/' + encodeURIComponent(attemptId),
      )
      return {
        attempt: mapApiAttempt(detail.attempt),
        result: detail.result ? mapApiResult(detail.result) : null,
        test: detail.test ? mapApiTestDetail(detail.test) : null,
      }
    } catch (err) {
      if (isNotFoundError(err)) return null
      throw err
    }
  },
}
