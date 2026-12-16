import type { QueryParams } from '@english-center/api-client'
import type {
  PublicScoreConversionPointDto,
  PublicStudentTestDto,
  PublicTestPartDto,
  TestDifficulty,
} from '@english-center/contracts'
import { isValidSlug } from '@english-center/utils'
import { staffRequest } from '@/features/auth/services/authService'
import {
  getStandardListeningScore,
  getStandardReadingScore,
} from '@/features/toeic-config/api/toeicConfigApi'
import type { VerifiedConversionRow } from '@/features/toeic-config/types/toeicConfig.types'
import {
  TOEIC_PARTS_META,
  type AuthoringAnswerKey,
  type AuthoringOption,
  type AuthoringTestPart,
  type AuthoringTestStatus,
  type ManagedToeicTestRecord,
  type TestPublishValidationResult,
  type TestVersionSnapshot,
  type TestWorkingDraft,
  type ToeicPartNumber,
  type ValidationIssue,
} from '@/features/learning/types/testAuthoring.types'

const BASE = '/staff/learning/tests'

interface ApiVersionSummary {
  versionId: string
  versionNumber: number
  versionCode: string
  conversionTableId: string | null
  conversionTableCode: string | null
  totalQuestions: number
  isPublished: boolean
  publishedBy: string | null
  publishedAt: string | null
  changeNote: string
}

interface ApiTestSummary {
  id: string
  code: string
  slug: string
  title: string
  collectionGroup: string
  skillCategory: 'listening_reading'
  difficulty: string
  conversionTableId: string | null
  conversionTableCode: string | null
  status: AuthoringTestStatus
  activeVersionNumber: number
  attemptsCount: number
  totalQuestions: number
  validationErrorCount: number
  hasWorkingDraft: boolean
  updatedAt: string
}

interface ApiTestDetail extends ApiTestSummary {
  durationMinutes: number
  standardTotalQuestions: number
  allowPartSelection: boolean
  availableDurationOptions: number[]
  thumbnailUrl: string
  sampleCheckAudioUrl: string
  versionHistory: ApiVersionSummary[]
  parts: AuthoringTestPart[]
  answerKeys: Record<string, AuthoringAnswerKey>
  workingDraft: TestWorkingDraft | null
  version: number
}

function mapSummaryToRecord(dto: ApiTestSummary): ManagedToeicTestRecord {
  return {
    id: dto.id,
    code: dto.code,
    slug: dto.slug,
    title: dto.title,
    collectionGroup: dto.collectionGroup,
    skillCategory: dto.skillCategory,
    difficulty: dto.difficulty as TestDifficulty,
    testType: 'Full Test 7 Parts',
    durationMinutes: 120,
    standardTotalQuestions: 200,
    allowPartSelection: true,
    availableDurationOptions: [15, 30, 45, 60, 90, 120],
    thumbnail: '',
    description: '',
    generalInstructions: [],
    status: dto.status,
    attemptsCount: dto.attemptsCount,
    activeVersionNumber: dto.activeVersionNumber,
    conversionTableId: dto.conversionTableId,
    conversionTableCode: dto.conversionTableCode,
    scoreScaleVersionCode: dto.conversionTableCode ?? '',
    totalQuestions: dto.totalQuestions,
    validationErrorCount: dto.validationErrorCount,
    hasWorkingDraft: dto.hasWorkingDraft,
    versionHistory: [],
    parts: [],
    answerKeys: {},
    updatedAt: dto.updatedAt,
  }
}

function mapDetailToRecord(dto: ApiTestDetail): ManagedToeicTestRecord {
  const versionHistory: TestVersionSnapshot[] = (dto.versionHistory ?? []).map((v) => ({
    versionId: v.versionId,
    versionNumber: v.versionNumber,
    versionCode: v.versionCode,
    publishedAt: v.publishedAt ?? '',
    publishedBy: v.publishedBy ?? '',
    totalQuestions: v.totalQuestions,
    scoreScaleVersionCode: v.conversionTableCode ?? '',
    changeNote: v.changeNote ?? '',
  }))
  return {
    ...mapSummaryToRecord(dto),
    durationMinutes: dto.durationMinutes,
    standardTotalQuestions: dto.standardTotalQuestions,
    allowPartSelection: dto.allowPartSelection,
    availableDurationOptions: dto.availableDurationOptions ?? [15, 30, 45, 60, 90, 120],
    thumbnail: dto.thumbnailUrl ?? '',
    sampleCheckAudioUrl: dto.sampleCheckAudioUrl ?? '',
    versionHistory,
    parts: dto.parts?.length ? dto.parts : buildEmptyPartsTemplate(),
    answerKeys: dto.answerKeys ?? {},
    workingDraft: dto.workingDraft ?? undefined,
    version: dto.version,
  }
}

export function clonePartsDeep(parts: readonly AuthoringTestPart[]): AuthoringTestPart[] {
  return parts.map((part) => ({
    ...part,
    groups: part.groups.map((grp) => ({
      ...grp,
      passages: grp.passages ? [...grp.passages] : undefined,
      questions: grp.questions.map((q) => ({
        ...q,
        options: q.options.map((opt) => ({ ...opt })),
      })),
    })),
  }))
}

export function cloneAnswerKeysDeep(
  keys: Readonly<Record<string, AuthoringAnswerKey>>,
): Record<string, AuthoringAnswerKey> {
  const cloned: Record<string, AuthoringAnswerKey> = {}
  for (const [qId, item] of Object.entries(keys)) {
    cloned[qId] = { ...item }
  }
  return cloned
}

export function isBrokenMediaUrl(rawUrl: string): boolean {
  const v = rawUrl.trim()
  if (!v) return false
  const lower = v.toLowerCase()
  if (lower.startsWith('failed:') || lower.includes('upload-failed') || lower === 'error') {
    return true
  }
  return !(
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('/')
  )
}

function isBlobMediaUrl(rawUrl: string): boolean {
  return rawUrl.trim().toLowerCase().startsWith('blob:')
}

export function buildEmptyPartsTemplate(): AuthoringTestPart[] {
  return TOEIC_PARTS_META.map((meta) => ({
    partNumber: meta.partNumber,
    partName: meta.partName,
    section: meta.section,
    groupedMode: meta.groupedMode,
    allowStandaloneSelection: true,
    instructions: meta.defaultInstructions,
    groups: [],
  }))
}

export function createOptionsForPart(
  _qId: string,
  partNumber: ToeicPartNumber,
  texts?: readonly string[],
): AuthoringOption[] {
  const labels: readonly ('A' | 'B' | 'C' | 'D')[] =
    partNumber === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']
  return labels.map((label, idx) => ({
    id: crypto.randomUUID(),
    label,
    text: texts?.[idx] ?? '',
  }))
}

export function renumberTestQuestions(parts: AuthoringTestPart[]): AuthoringTestPart[] {
  let seq = 0
  return parts.map((part) => ({
    ...part,
    groups: part.groups.map((grp, gIdx) => ({
      ...grp,
      displayOrder: gIdx + 1,
      questions: grp.questions.map((q) => {
        seq += 1
        return {
          ...q,
          partNumber: part.partNumber,
          groupId: grp.id,
          questionNumber: seq,
          displayOrder: seq,
        }
      }),
    })),
  }))
}

export function countTestQuestions(parts: readonly AuthoringTestPart[]): number {
  return parts.reduce(
    (sum, p) => sum + p.groups.reduce((gSum, g) => gSum + g.questions.length, 0),
    0,
  )
}

export function getAuthoringEditableTest(record: ManagedToeicTestRecord): ManagedToeicTestRecord {
  if (!record.workingDraft) return record
  return {
    ...record,
    parts: clonePartsDeep(record.workingDraft.parts),
    answerKeys: cloneAnswerKeysDeep(record.workingDraft.answerKeys),
  }
}

export function isImmutableVersionProtected(record: ManagedToeicTestRecord): boolean {
  return (
    record.status !== 'draft' ||
    record.activeVersionNumber > 0 ||
    record.attemptsCount > 0 ||
    record.versionHistory.length > 0
  )
}

export function getTargetPublishVersionNumber(record: ManagedToeicTestRecord): number {
  if (record.workingDraft) {
    return record.workingDraft.versionNumber
  }
  if (record.activeVersionNumber > 0 || record.versionHistory.length > 0) {
    return record.activeVersionNumber + 1
  }
  return 1
}

export function validateTestBeforePublish(
  test: ManagedToeicTestRecord,
  existingTests?: readonly ManagedToeicTestRecord[],
): TestPublishValidationResult {
  const errors: ValidationIssue[] = []
  const warnings: ValidationIssue[] = []

  if (test.skillCategory !== 'listening_reading') {
    errors.push({
      id: 'err-skill',
      severity: 'error',
      message: 'Hệ thống khảo thí hiện chỉ phát hành định dạng TOEIC Listening & Reading.',
    })
  }

  const trimmedCode = test.code.trim()
  const trimmedSlug = test.slug.trim()

  if (!trimmedCode || !test.title.trim() || !trimmedSlug) {
    errors.push({
      id: 'err-meta',
      severity: 'error',
      message: 'Thiếu Mã đề thi, Tên đề thi hoặc Đường dẫn Slug.',
    })
  }

  if (trimmedSlug && !isValidSlug(trimmedSlug.toLowerCase())) {
    errors.push({
      id: 'err-slug-format',
      severity: 'error',
      message: 'Đường dẫn Slug chỉ được chứa chữ thường a-z, số 0-9 và dấu gạch ngang (-).',
    })
  }

  if (existingTests) {
    if (
      trimmedCode &&
      existingTests.some(
        (other) =>
          other.id !== test.id &&
          other.code.trim().toUpperCase() === trimmedCode.toUpperCase(),
      )
    ) {
      errors.push({
        id: 'err-dup-code',
        severity: 'error',
        message: `Mã đề thi "${trimmedCode.toUpperCase()}" đã tồn tại trong ngân hàng đề.`,
      })
    }
    if (
      trimmedSlug &&
      existingTests.some(
        (other) =>
          other.id !== test.id &&
          other.slug.trim().toLowerCase() === trimmedSlug.toLowerCase(),
      )
    ) {
      errors.push({
        id: 'err-dup-slug',
        severity: 'error',
        message: `Đường dẫn Slug "${trimmedSlug.toLowerCase()}" đã tồn tại trong ngân hàng đề.`,
      })
    }
  }

  if (isBrokenMediaUrl(test.thumbnail)) {
    errors.push({
      id: 'err-broken-thumb',
      severity: 'error',
      message: 'Ảnh đại diện đề thi bị lỗi tải lên hoặc URL không hợp lệ.',
    })
  }
  if (isBlobMediaUrl(test.thumbnail)) {
    errors.push({
      id: 'err-blob-thumb',
      severity: 'error',
      message:
        'Ảnh đại diện đề thi đang dùng đường dẫn tạm thời. Vui lòng nhập URL bền vững trước khi xuất bản.',
    })
  }

  const computedTotalQuestions = countTestQuestions(test.parts)
  if (computedTotalQuestions === 0) {
    errors.push({
      id: 'err-zero-q',
      severity: 'error',
      message: 'Đề thi chưa có bất kỳ câu hỏi nào.',
    })
  }

  const seenGroupIds = new Set<string>()
  const seenQuestionIds = new Set<string>()
  const seenOptionIds = new Set<string>()

  for (const part of test.parts) {
    const partQuestionCount = part.groups.reduce((s, g) => s + g.questions.length, 0)
    if (computedTotalQuestions > 0 && partQuestionCount === 0) {
      warnings.push({
        id: `warn-empty-part-${part.partNumber}`,
        severity: 'warning',
        partNumber: part.partNumber,
        message: `${part.partName}: Chưa có câu hỏi nào.`,
      })
    }

    for (const grp of part.groups) {
      if (seenGroupIds.has(grp.id)) {
        errors.push({
          id: `err-dup-grp-${part.partNumber}-${grp.id}`,
          severity: 'error',
          partNumber: part.partNumber,
          message: `${part.partName}: Phát hiện trùng mã định danh nhóm câu hỏi (${grp.id}).`,
        })
      }
      seenGroupIds.add(grp.id)

      if (isBrokenMediaUrl(grp.audioUrl) || isBrokenMediaUrl(grp.imageUrl)) {
        errors.push({
          id: `err-grp-media-${grp.id}`,
          severity: 'error',
          partNumber: part.partNumber,
          message: `${part.partName}: Tệp media của nhóm "${grp.groupTitle || grp.id}" bị lỗi tải lên hoặc sai định dạng.`,
        })
      }
      if (isBlobMediaUrl(grp.audioUrl) || isBlobMediaUrl(grp.imageUrl)) {
        errors.push({
          id: `err-grp-blob-${grp.id}`,
          severity: 'error',
          partNumber: part.partNumber,
          message: `${part.partName}: Tệp media của nhóm "${grp.groupTitle || grp.id}" đang dùng URL tạm thời, không thể xuất bản.`,
        })
      }

      if (grp.questions.length === 0) {
        errors.push({
          id: `err-empty-grp-${grp.id}`,
          severity: 'error',
          partNumber: part.partNumber,
          message: `${part.partName}: Nhóm câu hỏi "${grp.groupTitle || grp.id}" đang rỗng (không có câu hỏi con).`,
        })
      }

      if (
        (part.partNumber === 6 || part.partNumber === 7) &&
        !grp.passageText.trim() &&
        !grp.imageUrl.trim() &&
        !(grp.passages && grp.passages.some((p) => p.trim()))
      ) {
        errors.push({
          id: `err-passage-${grp.id}`,
          severity: 'error',
          partNumber: part.partNumber,
          message: `${part.partName}: Nhóm "${grp.groupTitle}" thiếu nội dung đoạn văn đọc hiểu hoặc ảnh văn bản.`,
        })
      }

      for (const q of grp.questions) {
        const qTag = `Câu #${q.questionNumber} (Part ${part.partNumber})`
        const expectedOpts = part.partNumber === 2 ? 3 : 4

        if (seenQuestionIds.has(q.id)) {
          errors.push({
            id: `err-dup-q-${part.partNumber}-${q.questionNumber}-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Phát hiện trùng mã định danh câu hỏi (${q.id}).`,
          })
        }
        seenQuestionIds.add(q.id)

        for (const opt of q.options) {
          if (seenOptionIds.has(opt.id)) {
            errors.push({
              id: `err-dup-opt-${q.questionNumber}-${opt.id}`,
              severity: 'error',
              partNumber: part.partNumber,
              message: `${qTag}: Phát hiện trùng mã định danh lựa chọn đáp án (${opt.id}).`,
            })
          }
          seenOptionIds.add(opt.id)
        }

        if (isBrokenMediaUrl(q.audioUrl) || isBrokenMediaUrl(q.imageUrl)) {
          errors.push({
            id: `err-q-media-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Tệp âm thanh hoặc hình ảnh đính kèm bị lỗi tải lên.`,
          })
        }
        if (isBlobMediaUrl(q.audioUrl) || isBlobMediaUrl(q.imageUrl)) {
          errors.push({
            id: `err-q-blob-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Tệp âm thanh hoặc hình ảnh đang dùng URL tạm thời, không thể xuất bản.`,
          })
        }

        if (q.groupId !== grp.id) {
          errors.push({
            id: `err-orphan-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Liên kết nhóm câu hỏi không khớp.`,
          })
        }

        if (q.options.length !== expectedOpts) {
          errors.push({
            id: `err-optcount-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Yêu cầu đúng ${expectedOpts} lựa chọn đáp án.`,
          })
        }

        if (part.partNumber >= 3 && q.options.some((o) => !o.text.trim())) {
          errors.push({
            id: `err-opttext-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Các lựa chọn A, B, C, D ở Part ${part.partNumber} không được để trống nội dung.`,
          })
        }

        if (part.partNumber >= 3 && !q.questionText.trim()) {
          errors.push({
            id: `err-stem-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Thiếu nội dung câu hỏi.`,
          })
        }

        if (part.section === 'listening' && !q.audioUrl.trim() && !grp.audioUrl.trim()) {
          errors.push({
            id: `err-audio-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Câu hỏi Listening bắt buộc có tệp âm thanh ở cấp Câu hỏi hoặc Nhóm câu hỏi.`,
          })
        }

        if (part.partNumber === 1 && !q.imageUrl.trim()) {
          errors.push({
            id: `err-p1-img-${q.id}`,
            severity: 'error',
            partNumber: 1,
            message: `${qTag}: Câu mô tả tranh Part 1 bắt buộc đính kèm hình ảnh.`,
          })
        }

        const key = test.answerKeys[q.id]
        if (!key || !q.options.some((o) => o.id === key.correctOptionId)) {
          errors.push({
            id: `err-key-${q.id}`,
            severity: 'error',
            partNumber: part.partNumber,
            message: `${qTag}: Chưa thiết lập đáp án đúng hợp lệ.`,
          })
        } else if (!key.explanation.trim()) {
          warnings.push({
            id: `warn-exp-${q.id}`,
            severity: 'warning',
            partNumber: part.partNumber,
            message: `${qTag}: Chưa có lời giải thích chi tiết.`,
          })
        }
      }
    }
  }

  if (computedTotalQuestions > 0 && computedTotalQuestions !== test.standardTotalQuestions) {
    warnings.push({
      id: 'warn-qcount-standard',
      severity: 'warning',
      message: `Số câu thực tế đã nhập (${computedTotalQuestions} câu) khác với chỉ tiêu chuẩn khai báo (${test.standardTotalQuestions} câu).`,
    })
  }

  return { errors, warnings, computedTotalQuestions }
}

function mapConversionRowsToPublicPoints(
  rows?: readonly VerifiedConversionRow[],
): PublicScoreConversionPointDto[] {
  if (rows && rows.length > 0) {
    return rows.map((row, idx) => {
      const raw = row.rawCorrectCount ?? idx
      const minRatio = Math.min(1, Math.max(0, raw / 100))
      return {
        minRatio,
        listeningScore: row.listeningScaledScore,
        readingScore: row.readingScaledScore,
      }
    })
  }
  return Array.from({ length: 101 }, (_, raw) => ({
    minRatio: raw / 100,
    listeningScore: getStandardListeningScore(raw),
    readingScore: getStandardReadingScore(raw),
  }))
}

export function projectPublicStudentTestPayload(
  record: ManagedToeicTestRecord,
  activeConversionRows?: readonly VerifiedConversionRow[],
): PublicStudentTestDto {
  const renumbered = renumberTestQuestions(clonePartsDeep(record.parts))
  const totalQuestions = countTestQuestions(renumbered)

  const mappedParts: PublicTestPartDto[] = renumbered.map((part, pIdx) => {
    const meta =
      TOEIC_PARTS_META.find((m) => m.partNumber === part.partNumber) ?? TOEIC_PARTS_META[0]!
    const partQuestions = part.groups.flatMap((g) => g.questions)
    const contentTypesLabel =
      part.partNumber === 1
        ? 'Hình ảnh & Âm thanh'
        : part.partNumber === 2
          ? 'Hỏi – Đáp âm thanh (3 lựa chọn)'
          : part.partNumber <= 4
            ? 'Hội thoại / Bài nói & Nhóm câu hỏi'
            : part.partNumber === 5
              ? 'Trắc nghiệm hoàn thành câu đơn'
              : 'Đoạn văn đọc hiểu & Chùm câu hỏi'

    return {
      id: `${record.id}-part-${part.partNumber}`,
      partNumber: part.partNumber,
      section: part.section,
      title: meta.title,
      englishTitle: meta.englishTitle,
      vietnameseTitle: meta.vietnameseTitle,
      description: part.instructions || meta.defaultInstructions,
      contentTypesLabel,
      questionCount: partQuestions.length,
      standardToeicCount: meta.standardToeicCount,
      suggestedMinutes: meta.suggestedMinutes,
      allowStandaloneSelection: part.allowStandaloneSelection,
      instructions: [part.instructions || meta.defaultInstructions],
      importantNotes:
        part.section === 'listening'
          ? ['Âm thanh phát liên tục ở chế độ thi thật; lắng nghe kỹ trước khi chọn đáp án.']
          : ['Phân bổ thời gian hợp lý để hoàn thành toàn bộ các đoạn văn đọc hiểu.'],
      displayOrder: pIdx + 1,
      questionGroups: part.groups.map((grp) => ({
        id: grp.id,
        partNumber: part.partNumber,
        groupTitle: grp.groupTitle || undefined,
        passage: grp.passageText.trim() || undefined,
        passages:
          grp.passages && grp.passages.some((p) => p.trim())
            ? grp.passages.filter((p) => p.trim())
            : undefined,
        audioUrl: grp.audioUrl.trim() || undefined,
        audioDurationSeconds: grp.audioDurationSeconds,
        imageUrl: grp.imageUrl.trim() || undefined,
        displayOrder: grp.displayOrder,
        questions: grp.questions.map((q) => ({
          id: q.id,
          questionNumber: q.questionNumber,
          questionText: q.questionText,
          audioUrl: q.audioUrl.trim() || undefined,
          audioDurationSeconds: q.audioDurationSeconds,
          imageUrl: q.imageUrl.trim() || undefined,
          displayOrder: q.displayOrder,
          options: q.options.map((opt) => ({
            id: opt.id,
            label: opt.label,
            text: opt.text,
          })),
        })),
      })),
    }
  })

  return {
    id: record.id,
    code: record.code,
    slug: record.slug,
    title: record.title,
    collectionGroup: record.collectionGroup,
    difficulty: record.difficulty,
    testType: 'full_test',
    duration: record.durationMinutes,
    totalQuestions,
    standardTotalQuestions: record.standardTotalQuestions,
    attemptsCount: record.attemptsCount,
    allowPartSelection: record.allowPartSelection,
    availableDurationOptions: [...record.availableDurationOptions],
    thumbnail: record.thumbnail,
    description: record.description,
    generalInstructions:
      record.generalInstructions.length > 0
        ? [...record.generalInstructions]
        : ['Đọc kỹ hướng dẫn từng phần trước khi bắt đầu làm bài.'],
    status: record.status === 'archived' ? 'hidden' : record.status,
    activeVersionNumber: record.activeVersionNumber,
    scoreScaleVersionCode: record.scoreScaleVersionCode,
    createdAt:
      record.versionHistory[record.versionHistory.length - 1]?.publishedAt ?? record.updatedAt,
    updatedAt: record.updatedAt,
    parts: mappedParts,
    scoreConversionTable: mapConversionRowsToPublicPoints(activeConversionRows),
  }
}

export const testAuthoringApi = {
  async listTests(params?: QueryParams): Promise<ManagedToeicTestRecord[]> {
    const items = await staffRequest<ApiTestSummary[]>('GET', BASE, undefined, { params })
    return items.map(mapSummaryToRecord)
  },

  async getTestById(id: string): Promise<ManagedToeicTestRecord> {
    const detail = await staffRequest<ApiTestDetail>('GET', `${BASE}/${encodeURIComponent(id)}`)
    return mapDetailToRecord(detail)
  },

  async createDraftTest(input: {
    title: string
    collectionGroup: string
    conversionTableId?: string | null
  }): Promise<ManagedToeicTestRecord> {
    const detail = await staffRequest<ApiTestDetail>('POST', BASE, {
      title: input.title.trim(),
      collectionGroup: input.collectionGroup.trim() || 'Chung',
      conversionTableId: input.conversionTableId ?? null,
    })
    return mapDetailToRecord(detail)
  },

  async forkWorkingDraftVersion(id: string): Promise<ManagedToeicTestRecord> {
    const detail = await staffRequest<ApiTestDetail>(
      'POST',
      `${BASE}/${encodeURIComponent(id)}/working-draft`,
    )
    return mapDetailToRecord(detail)
  },

  async discardWorkingDraft(id: string): Promise<ManagedToeicTestRecord> {
    const detail = await staffRequest<ApiTestDetail>(
      'DELETE',
      `${BASE}/${encodeURIComponent(id)}/working-draft`,
    )
    return mapDetailToRecord(detail)
  },

  async saveTestAuthoring(
    updatedDraft: ManagedToeicTestRecord,
  ): Promise<{ saved: ManagedToeicTestRecord; forkedNewVersion: boolean }> {
    const hadWorkingDraft = Boolean(updatedDraft.workingDraft)
    const detail = await staffRequest<ApiTestDetail>(
      'PUT',
      `${BASE}/${encodeURIComponent(updatedDraft.id)}`,
      {
        title: updatedDraft.title.trim(),
        collectionGroup: updatedDraft.collectionGroup.trim() || 'Chung',
        difficulty: updatedDraft.difficulty,
        conversionTableId: updatedDraft.conversionTableId ?? null,
        durationMinutes: updatedDraft.durationMinutes,
        allowPartSelection: updatedDraft.allowPartSelection,
        availableDurationOptions: updatedDraft.availableDurationOptions,
        thumbnailUrl: updatedDraft.thumbnail ?? '',
        sampleCheckAudioUrl: updatedDraft.sampleCheckAudioUrl ?? '',
        parts: updatedDraft.parts,
        answerKeys: updatedDraft.answerKeys,
        version: updatedDraft.version ?? 1,
      },
    )
    const saved = mapDetailToRecord(detail)
    return { saved, forkedNewVersion: !hadWorkingDraft && Boolean(saved.workingDraft) }
  },

  async publishTestVersion(
    id: string,
    _actorLabel: string,
    changeNote: string,
    _expectedUpdatedAt?: string,
  ): Promise<ManagedToeicTestRecord> {
    const detail = await staffRequest<ApiTestDetail>(
      'POST',
      `${BASE}/${encodeURIComponent(id)}/publish`,
      { changeNote: changeNote.trim() },
    )
    return mapDetailToRecord(detail)
  },

  async setTestStatus(id: string, status: AuthoringTestStatus): Promise<ManagedToeicTestRecord> {
    const summary = await staffRequest<ApiTestSummary>(
      'PATCH',
      `${BASE}/${encodeURIComponent(id)}/status`,
      { status },
    )
    return mapSummaryToRecord(summary)
  },

  async cloneTest(id: string): Promise<ManagedToeicTestRecord> {
    const detail = await staffRequest<ApiTestDetail>(
      'POST',
      `${BASE}/${encodeURIComponent(id)}/clone`,
    )
    return mapDetailToRecord(detail)
  },
}
