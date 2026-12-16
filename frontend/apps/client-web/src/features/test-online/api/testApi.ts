import type { QueryParams } from '@english-center/api-client'
import { clientRequest } from '@/features/auth/services/authService'
import type {
  QuestionGroup,
  Test,
  TestDifficulty,
  TestOption,
  TestPart,
  TestPublicationStatus,
  TestQuestion,
  ToeicPartNumber,
  ToeicSectionType,
} from '@/features/test-online/types/test.types'

interface ApiOptionDto {
  id: string
  label: 'A' | 'B' | 'C' | 'D'
  text: string
  imageUrl?: string
}

interface ApiQuestionDto {
  id: string
  questionNumber: number
  partNumber: number
  groupId: string
  questionText: string
  audioUrl: string
  audioDurationSeconds?: number | null
  imageUrl: string
  imageAlt?: string
  options: ApiOptionDto[]
  displayOrder: number
}

interface ApiQuestionGroupDto {
  id: string
  partNumber: number
  groupTitle: string
  audioGroupId: string | null
  passageText: string
  passages: string[]
  audioUrl: string
  audioDurationSeconds?: number | null
  imageUrl: string
  imageAlt?: string
  questions: ApiQuestionDto[]
  displayOrder: number
}

interface ApiPartDto {
  id: string
  partNumber: number
  section: ToeicSectionType
  partName: string
  instructions: string[]
  questionCount: number
  allowStandaloneSelection: boolean
  questionGroups: ApiQuestionGroupDto[]
  displayOrder: number
}

export interface ApiPublicTestCatalogItem {
  id: string
  code: string
  slug: string
  title: string
  collectionGroup: string
  skillCategory: 'listening_reading'
  difficulty: string
  durationMinutes: number
  totalQuestions: number
  standardTotalQuestions: number
  attemptsCount: number
  status: TestPublicationStatus
  activeVersionNumber: number
  thumbnailUrl: string
}

export interface ApiPublicTestDetail extends ApiPublicTestCatalogItem {
  testVersionId: string
  allowPartSelection: boolean
  availableDurationOptions: number[]
  sampleCheckAudioUrl: string
  parts: ApiPartDto[]
}

const PART_META: Record<
  ToeicPartNumber,
  {
    title: string
    englishTitle: string
    vietnameseTitle: string
    contentTypesLabel: string
    standardToeicCount: number
    suggestedMinutes: number
    defaultInstruction: string
  }
> = {
  1: {
    title: 'PART 1',
    englishTitle: 'Photographs',
    vietnameseTitle: 'Mô tả hình ảnh',
    contentTypesLabel: 'Hình ảnh & Âm thanh',
    standardToeicCount: 6,
    suggestedMinutes: 4,
    defaultInstruction: 'Nghe 4 câu mô tả bức hình và chọn đáp án đúng nhất A, B, C hoặc D.',
  },
  2: {
    title: 'PART 2',
    englishTitle: 'Question-Response',
    vietnameseTitle: 'Hỏi – Đáp ngắn',
    contentTypesLabel: 'Hỏi – Đáp âm thanh (3 lựa chọn)',
    standardToeicCount: 25,
    suggestedMinutes: 8,
    defaultInstruction: 'Nghe câu hỏi/phát biểu và 3 lời hồi đáp A, B, C để chọn câu phù hợp nhất.',
  },
  3: {
    title: 'PART 3',
    englishTitle: 'Conversations',
    vietnameseTitle: 'Đoạn hội thoại',
    contentTypesLabel: 'Hội thoại & Nhóm câu hỏi',
    standardToeicCount: 39,
    suggestedMinutes: 17,
    defaultInstruction: 'Nghe đoạn hội thoại ngắn và trả lời chùm câu hỏi đi kèm.',
  },
  4: {
    title: 'PART 4',
    englishTitle: 'Talks',
    vietnameseTitle: 'Bài nói ngắn',
    contentTypesLabel: 'Bài nói & Nhóm câu hỏi',
    standardToeicCount: 30,
    suggestedMinutes: 16,
    defaultInstruction: 'Nghe bài nói ngắn từ một người nói và trả lời chùm câu hỏi đi kèm.',
  },
  5: {
    title: 'PART 5',
    englishTitle: 'Incomplete Sentences',
    vietnameseTitle: 'Hoàn thành câu',
    contentTypesLabel: 'Trắc nghiệm hoàn thành câu đơn',
    standardToeicCount: 30,
    suggestedMinutes: 12,
    defaultInstruction: 'Chọn từ hoặc cụm từ đúng nhất để điền vào chỗ trống trong câu.',
  },
  6: {
    title: 'PART 6',
    englishTitle: 'Text Completion',
    vietnameseTitle: 'Hoàn thành đoạn văn',
    contentTypesLabel: 'Đoạn văn & Chùm câu hỏi',
    standardToeicCount: 16,
    suggestedMinutes: 10,
    defaultInstruction: 'Đọc đoạn văn bản và chọn đáp án đúng điền vào từng chỗ trống.',
  },
  7: {
    title: 'PART 7',
    englishTitle: 'Reading Comprehension',
    vietnameseTitle: 'Đọc hiểu đơn & đa đoạn',
    contentTypesLabel: 'Đọc hiểu đơn & đa đoạn',
    standardToeicCount: 54,
    suggestedMinutes: 53,
    defaultInstruction: 'Đọc đoạn văn đơn hoặc đa đoạn văn và trả lời chùm câu hỏi đọc hiểu.',
  },
}

function isNotFoundError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'status' in err && (err as { status?: unknown }).status === 404
}

function mapPart(dto: ApiPartDto): TestPart {
  const partNumber = dto.partNumber as ToeicPartNumber
  const meta = PART_META[partNumber] ?? PART_META[1]
  const instructions = dto.instructions?.length ? dto.instructions : [meta.defaultInstruction]
  const questionGroups: QuestionGroup[] = (dto.questionGroups ?? []).map((g) => ({
    id: g.id,
    partNumber,
    groupTitle: g.groupTitle || undefined,
    audioGroupId: g.audioGroupId || undefined,
    passageText: g.passageText || undefined,
    passages: g.passages?.length ? g.passages : undefined,
    audioUrl: g.audioUrl || undefined,
    audioDurationSeconds: g.audioDurationSeconds ?? undefined,
    imageUrl: g.imageUrl || undefined,
    imageAlt: g.imageAlt || undefined,
    displayOrder: g.displayOrder,
    questions: (g.questions ?? []).map(
      (q): TestQuestion => ({
        id: q.id,
        questionNumber: q.questionNumber,
        partNumber,
        groupId: q.groupId,
        questionText: q.questionText || undefined,
        audioUrl: q.audioUrl || undefined,
        audioDurationSeconds: q.audioDurationSeconds ?? undefined,
        imageUrl: q.imageUrl || undefined,
        imageAlt: q.imageAlt || undefined,
        displayOrder: q.displayOrder,
        options: (q.options ?? []).map(
          (o): TestOption => ({
            id: o.id,
            label: o.label,
            text: o.text || undefined,
            imageUrl: o.imageUrl || undefined,
          }),
        ),
      }),
    ),
  }))

  return {
    id: dto.id,
    partNumber,
    section: dto.section,
    title: meta.title,
    englishTitle: meta.englishTitle,
    vietnameseTitle: meta.vietnameseTitle,
    description: instructions[0] ?? meta.defaultInstruction,
    instructions,
    contentTypesLabel: meta.contentTypesLabel,
    importantNotes:
      dto.section === 'listening'
        ? ['Phần Listening chỉ phát âm thanh một lần duy nhất theo quy chế phòng thi.']
        : ['Phần Reading cho phép chuyển câu linh hoạt và đánh dấu câu cần xem lại.'],
    questionCount: dto.questionCount,
    standardToeicCount: meta.standardToeicCount,
    suggestedMinutes: meta.suggestedMinutes,
    allowStandaloneSelection: dto.allowStandaloneSelection,
    questionGroups,
    displayOrder: dto.displayOrder,
  }
}

export function mapApiCatalogItem(dto: ApiPublicTestCatalogItem): Test {
  return {
    id: dto.id,
    code: dto.code,
    title: dto.title,
    slug: dto.slug,
    collectionGroup: dto.collectionGroup,
    skillCategory: dto.skillCategory,
    description: '',
    thumbnail: dto.thumbnailUrl ?? '',
    difficulty: dto.difficulty as TestDifficulty,
    testType: 'Full Test 7 Parts',
    duration: dto.durationMinutes,
    totalQuestions: dto.totalQuestions,
    standardTotalQuestions: dto.standardTotalQuestions,
    attemptsCount: dto.attemptsCount,
    createdAt: '',
    allowPartSelection: true,
    availableDurationOptions: [15, 30, 45, 60, 90, 120],
    status: dto.status,
    generalInstructions: [
      'Phần Listening (Part 1 – Part 4) phát âm thanh một lần duy nhất.',
      'Phần Reading (Part 5 – Part 7) cho phép chuyển câu tự do và đánh dấu xem lại.',
    ],
    sampleCheckAudioUrl: '',
    parts: [],
  }
}

export function mapApiTestDetail(dto: ApiPublicTestDetail): Test {
  return {
    ...mapApiCatalogItem(dto),
    testVersionId: dto.testVersionId,
    allowPartSelection: dto.allowPartSelection,
    availableDurationOptions: dto.availableDurationOptions?.length
      ? dto.availableDurationOptions
      : [15, 30, 45, 60, 90, 120],
    sampleCheckAudioUrl: dto.sampleCheckAudioUrl ?? '',
    parts: (dto.parts ?? []).map(mapPart),
  }
}

export const testApi = {
  async getTests(params?: QueryParams): Promise<Test[]> {
    const list = await clientRequest<ApiPublicTestCatalogItem[]>('GET', '/public/tests', undefined, { params })
    return list.map(mapApiCatalogItem)
  },

  async getTestBySlug(slug: string): Promise<Test | null> {
    try {
      const detail = await clientRequest<ApiPublicTestDetail>(
        'GET',
        '/public/tests/' + encodeURIComponent(slug),
      )
      return mapApiTestDetail(detail)
    } catch (err) {
      if (isNotFoundError(err)) return null
      throw err
    }
  },

  async getTestById(testId: string, versionId?: string): Promise<Test | null> {
    try {
      const detail = await clientRequest<ApiPublicTestDetail>(
        'GET',
        '/public/tests/id/' + encodeURIComponent(testId),
        undefined,
        { params: versionId ? { versionId } : undefined },
      )
      return mapApiTestDetail(detail)
    } catch (err) {
      if (isNotFoundError(err)) return null
      throw err
    }
  },
}
