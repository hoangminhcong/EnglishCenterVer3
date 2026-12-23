import { queryClient } from '@/services/api/queryClient'
import { CLIENT_QUERY_KEYS } from '@/services/api/queryKeys'
import { clientRequest } from '@/features/auth/services/authService'
import type {
  AudioGroupState,
  AudioPlaybackStatus,
  PartPerformanceStat,
  QuestionReviewDetail,
  StartAttemptPayload,
  TestAttempt,
  TestAttemptResult,
  ToeicPartNumber,
} from '@/features/test-online/types/test.types'

export interface ApiAttemptDto {
  id: string
  studentId: string
  testId: string
  testVersionId: string
  testSlug: string
  testCode: string
  testTitle: string
  practiceMode: TestAttempt['practiceMode']
  selectedParts: number[]
  selectedDurationMinutes: number
  startedAt: string
  deadlineAt: string
  timerPausedAt: string | null
  submittedAt: string | null
  status: TestAttempt['status']
  answers: Record<string, string>
  flaggedQuestionIds: string[]
  audioStates: Record<string, AudioGroupState>
  introducedParts: number[]
  currentPartNumber: number
  currentStage: 'part_intro' | 'questions'
  currentQuestionId: string | null
  listeningCompleted: boolean
  listeningJustCompletedNotice: boolean
}

export interface ApiResultDto {
  attemptId: string
  testId: string
  testVersionId: string
  testSlug: string
  testCode: string
  testTitle: string
  practiceMode: TestAttemptResult['practiceMode']
  isFullTestScoreEligible: boolean
  selectedParts: number[]
  selectedDurationMinutes: number
  startedAt: string
  deadlineAt: string
  submittedAt: string
  actualDurationSeconds: number
  status: 'submitted' | 'expired'
  totalQuestions: number
  answeredCount: number
  correctCount: number
  incorrectCount: number
  unansweredCount: number
  accuracyPercent: number
  listeningCorrect: number
  listeningTotal: number
  readingCorrect: number
  readingTotal: number
  convertedListeningScore: number | null
  convertedReadingScore: number | null
  convertedTotalScore: number | null
  partStats: PartPerformanceStat[]
  strongParts: number[]
  improvementParts: number[]
  reviews: Record<string, QuestionReviewDetail>
}

function isNotFoundError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'status' in err && (err as { status?: unknown }).status === 404
}

export function mapApiAttempt(dto: ApiAttemptDto): TestAttempt {
  return {
    id: dto.id,
    studentId: dto.studentId,
    testId: dto.testId,
    testVersionId: dto.testVersionId,
    testSlug: dto.testSlug,
    testCode: dto.testCode,
    testTitle: dto.testTitle,
    practiceMode: dto.practiceMode,
    selectedParts: dto.selectedParts as ToeicPartNumber[],
    selectedDuration: dto.selectedDurationMinutes,
    startedAt: dto.startedAt,
    deadlineAt: dto.deadlineAt,
    timerPausedAt: dto.timerPausedAt ?? undefined,
    submittedAt: dto.submittedAt ?? undefined,
    status: dto.status,
    answers: dto.answers ?? {},
    flaggedQuestionIds: dto.flaggedQuestionIds ?? [],
    audioStates: dto.audioStates ?? {},
    introducedParts: (dto.introducedParts ?? []) as ToeicPartNumber[],
    currentPartNumber: dto.currentPartNumber as ToeicPartNumber,
    currentStage: dto.currentStage,
    currentQuestionId: dto.currentQuestionId ?? undefined,
    listeningCompleted: dto.listeningCompleted,
    listeningJustCompletedNotice: dto.listeningJustCompletedNotice,
  }
}

export function mapApiResult(dto: ApiResultDto): TestAttemptResult {
  return {
    attemptId: dto.attemptId,
    testId: dto.testId,
    testVersionId: dto.testVersionId,
    testSlug: dto.testSlug,
    testCode: dto.testCode,
    testTitle: dto.testTitle,
    practiceMode: dto.practiceMode,
    isFullTestScoreEligible: dto.isFullTestScoreEligible,
    selectedParts: dto.selectedParts as ToeicPartNumber[],
    selectedDuration: dto.selectedDurationMinutes,
    startedAt: dto.startedAt,
    deadlineAt: dto.deadlineAt,
    submittedAt: dto.submittedAt,
    actualDurationSeconds: dto.actualDurationSeconds,
    status: dto.status,
    totalQuestions: dto.totalQuestions,
    answeredCount: dto.answeredCount,
    correctCount: dto.correctCount,
    incorrectCount: dto.incorrectCount,
    unansweredCount: dto.unansweredCount,
    accuracyPercent: dto.accuracyPercent,
    listeningCorrect: dto.listeningCorrect,
    listeningTotal: dto.listeningTotal,
    readingCorrect: dto.readingCorrect,
    readingTotal: dto.readingTotal,
    convertedListeningScore: dto.convertedListeningScore,
    convertedReadingScore: dto.convertedReadingScore,
    convertedTotalScore: dto.convertedTotalScore,
    partStats: dto.partStats ?? [],
    strongParts: (dto.strongParts ?? []) as ToeicPartNumber[],
    improvementParts: (dto.improvementParts ?? []) as ToeicPartNumber[],
    reviews: dto.reviews ?? {},
  }
}

function invalidateTestOnlineQueries() {
  void queryClient.invalidateQueries({ queryKey: CLIENT_QUERY_KEYS.testOnline.all })
}

export const attemptApi = {
  async findInProgressAttemptByTestSlug(testSlug: string): Promise<TestAttempt | null> {
    const res = await clientRequest<{ attempt: ApiAttemptDto | null }>(
      'GET',
      '/public/test-attempts/in-progress',
      undefined,
      { params: { testSlug } },
    )
    return res.attempt ? mapApiAttempt(res.attempt) : null
  },

  async discardInProgressAttempt(attemptId: string): Promise<void> {
    await clientRequest('POST', '/public/test-attempts/' + encodeURIComponent(attemptId) + '/discard')
    invalidateTestOnlineQueries()
  },

  async startAttempt(payload: StartAttemptPayload): Promise<TestAttempt> {
    const created = await clientRequest<ApiAttemptDto>('POST', '/public/test-attempts/start', {
      testId: payload.testId,
      practiceMode: payload.practiceMode,
      selectedParts: payload.selectedParts,
      selectedDurationMinutes: payload.selectedDuration,
    })
    invalidateTestOnlineQueries()
    return mapApiAttempt(created)
  },

  async getAttemptById(attemptId: string): Promise<TestAttempt | null> {
    try {
      const dto = await clientRequest<ApiAttemptDto>(
        'GET',
        '/public/test-attempts/' + encodeURIComponent(attemptId),
      )
      return mapApiAttempt(dto)
    } catch (err) {
      if (isNotFoundError(err)) return null
      throw err
    }
  },

  async pauseForReload(attemptId: string, currentQuestionId?: string): Promise<TestAttempt> {
    const dto = await clientRequest<ApiAttemptDto>(
      'PATCH', '/public/test-attempts/' + encodeURIComponent(attemptId) + '/progress',
      { pauseForReload: true, currentQuestionId }, { keepalive: true },
    )
    return mapApiAttempt(dto)
  },

  async saveAttemptProgress(
    attemptId: string,
    patch: Partial<
      Pick<
        TestAttempt,
        | 'answers'
        | 'flaggedQuestionIds'
        | 'introducedParts'
        | 'currentPartNumber'
        | 'currentStage'
        | 'currentQuestionId'
        | 'listeningCompleted'
        | 'listeningJustCompletedNotice'
      >
    > & { audioStates?: Record<string, Pick<AudioGroupState, 'audioGroupId' | 'status'>> },
  ): Promise<TestAttempt> {
    const updated = await clientRequest<ApiAttemptDto>(
      'PATCH',
      '/public/test-attempts/' + encodeURIComponent(attemptId) + '/progress',
      patch,
    )
    return mapApiAttempt(updated)
  },

  async updateAudioStatus(
    attemptId: string,
    audioGroupId: string,
    status: AudioPlaybackStatus,
  ): Promise<TestAttempt | null> {
    const updated = await clientRequest<ApiAttemptDto>(
      'PATCH',
      '/public/test-attempts/' + encodeURIComponent(attemptId) + '/progress',
      {
        audioStates: {
          [audioGroupId]: {
            audioGroupId,
            status,
          },
        },
      },
    )
    return mapApiAttempt(updated)
  },

  async confirmPartIntroduction(
    attemptId: string,
    partNumber: ToeicPartNumber,
    firstQuestionId?: string,
  ): Promise<TestAttempt> {
    const updated = await clientRequest<ApiAttemptDto>(
      'PATCH',
      '/public/test-attempts/' + encodeURIComponent(attemptId) + '/progress',
      {
        introducedParts: [partNumber],
        currentPartNumber: partNumber,
        currentStage: 'questions',
        currentQuestionId: firstQuestionId ?? null,
        listeningJustCompletedNotice: false,
      },
    )
    return mapApiAttempt(updated)
  },

  async submitAttempt(
    attemptId: string,
    reason: 'submitted' | 'expired' = 'submitted',
  ): Promise<TestAttemptResult> {
    const dto = await clientRequest<ApiResultDto>(
      'POST',
      '/public/test-attempts/' + encodeURIComponent(attemptId) + '/submit',
      { reason },
    )
    invalidateTestOnlineQueries()
    return mapApiResult(dto)
  },

  async getAttemptResult(attemptId: string): Promise<TestAttemptResult | null> {
    try {
      const dto = await clientRequest<ApiResultDto>(
        'GET',
        '/public/test-attempts/' + encodeURIComponent(attemptId) + '/result',
      )
      return mapApiResult(dto)
    } catch (err) {
      if (isNotFoundError(err)) return null
      throw err
    }
  },
}
