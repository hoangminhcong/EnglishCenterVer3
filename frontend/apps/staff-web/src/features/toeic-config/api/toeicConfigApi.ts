import { StaffApiClientError } from '@/services/api/httpClient'
import { mockDelay, readMockCollection, writeMockCollection } from '../../../services/mock/mockStorage.ts'
import { createUniqueId } from '@/shared/utils/staffFormatters'
import type {
  ScoreConversionTableVersion,
  ToeicMilestoneRecord,
  ToeicScoreScaleVersion,
  VerifiedConversionRow,
} from '@/features/toeic-config/types/toeicConfig.types'

export const TOEIC_SCALES_MOCK_KEY = 'ec_staff_mock_toeic_scales_v6'
export const TOEIC_CONVERSIONS_MOCK_KEY = 'ec_staff_mock_toeic_conversions_v6'
export const TOEIC_MILESTONES_MOCK_KEY = 'ec_staff_mock_toeic_milestones_v6'

export function getStandardListeningScore(rawCorrect: number): number {
  const n = Math.min(100, Math.max(0, Math.round(rawCorrect)))
  if (n === 0) return 5
  if (n <= 75) return (n + 2) * 5
  if (n <= 95) return (n + 3) * 5
  return 495
}

export function getStandardReadingScore(rawCorrect: number): number {
  const n = Math.min(100, Math.max(0, Math.round(rawCorrect)))
  if (n <= 2) return 5
  return (n - 1) * 5
}

export function buildStandardToeicConversionRows(): VerifiedConversionRow[] {
  return Array.from({ length: 101 }, (_, raw) => ({
    rawCorrectCount: raw,
    correctCountLabel: `${raw} câu đúng`,
    listeningScaledScore: getStandardListeningScore(raw),
    readingScaledScore: getStandardReadingScore(raw),
  }))
}

function buildSeedScales(): ToeicScoreScaleVersion[] {
  return [
    {
      id: 'scale-ets-lr-v1',
      versionCode: 'ETS-LR-990',
      name: 'Khung thang điểm chuẩn TOEIC Listening & Reading (10–990)',
      listeningMin: 5,
      listeningMax: 495,
      readingMin: 5,
      readingMax: 495,
      totalMin: 10,
      totalMax: 990,
      speakingMin: 0,
      speakingMax: 0,
      writingMin: 0,
      writingMax: 0,
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      verifiedSource: '',
      changeReason: '',
      status: 'active',
      updatedAt: '2026-10-01T08:00:00.000Z',
    },
  ]
}

function buildSeedConversionTables(): ScoreConversionTableVersion[] {
  return [
    {
      id: 'conv-ets-2026-v1',
      versionCode: 'ETS-CONV-2026',
      title: 'Bảng quy đổi điểm chuẩn TOEIC Listening & Reading (0–100 câu)',
      scaleVersionId: 'scale-ets-lr-v1',
      verifiedSourceUrlOrCitation: '',
      effectiveFrom: '2026-01-01',
      status: 'active',
      rows: buildStandardToeicConversionRows(),
    },
  ]
}

function readConversionTables(): ScoreConversionTableVersion[] {
  const tables = readMockCollection(TOEIC_CONVERSIONS_MOCK_KEY, buildSeedConversionTables)
  let migrated = false
  const next = tables.map((table) => {
    if (table.id === 'conv-ets-2026-v1' && table.rows.length !== 101) {
      migrated = true
      return {
        ...table,
        title: 'Bảng quy đổi điểm chuẩn TOEIC Listening & Reading (0–100 câu)',
        rows: buildStandardToeicConversionRows(),
      }
    }
    return table
  })
  if (migrated) {
    writeMockCollection(TOEIC_CONVERSIONS_MOCK_KEY, next)
  }
  return next
}

function buildSeedMilestones(): ToeicMilestoneRecord[] {
  return [
    {
      id: 'ms-foundation',
      code: 'MS-FOUNDATION',
      label: 'Xây dựng nền tảng (0 -> 300+)',
      minScore: 10,
      maxScore: 300,
      description: 'Chuẩn hóa ngữ âm, từ vựng căn bản và cấu trúc câu đơn cho học viên mất gốc.',
      applicabilityScope: 'new_enrollments_only',
      linkedCourseIds: ['foundation-toeic'],
      isActive: true,
      updatedAt: '2026-10-05T08:00:00.000Z',
    },
    {
      id: 'ms-350',
      code: 'MS-350',
      label: '350+ TOEIC Sơ cấp',
      minScore: 300,
      maxScore: 445,
      description: 'Làm quen định dạng đề thi ETS và nắm vững chiến thuật Part 1, 2, 5.',
      applicabilityScope: 'new_enrollments_only',
      linkedCourseIds: ['beginners-toeic'],
      isActive: true,
      updatedAt: '2026-10-05T08:00:00.000Z',
    },
    {
      id: 'ms-450',
      code: 'MS-450',
      label: '450–600+ TOEIC Chuẩn đầu ra Đại học',
      minScore: 450,
      maxScore: 650,
      description: 'Đạt chuẩn đầu ra tiếng Anh các trường Đại học khối Kinh tế – Kỹ thuật.',
      applicabilityScope: 'new_enrollments_only',
      linkedCourseIds: ['camp-bomb-toeic'],
      isActive: true,
      updatedAt: '2026-10-05T08:00:00.000Z',
    },
    {
      id: 'ms-700',
      code: 'MS-700',
      label: '700–900+ TOEIC Chuyên sâu Đi làm',
      minScore: 700,
      maxScore: 990,
      description: 'Sử dụng thành thạo tiếng Anh thương mại trong môi trường doanh nghiệp quốc tế.',
      applicabilityScope: 'new_enrollments_only',
      linkedCourseIds: ['submarine-toeic'],
      isActive: true,
      updatedAt: '2026-10-05T08:00:00.000Z',
    },
  ]
}

export function getActiveScaleCodeSync(): string | null {
  const scales = readMockCollection(TOEIC_SCALES_MOCK_KEY, buildSeedScales)
  return (scales.find((s) => s.status === 'active') ?? scales[0])?.versionCode ?? null
}

export function getActiveConversionTableSync(): ScoreConversionTableVersion | null {
  const tables = readConversionTables()
  return tables.find((t) => t.status === 'active') ?? tables[0] ?? null
}

export function getConversionTableByCodeSync(code?: string | null): ScoreConversionTableVersion | null {
  const tables = readConversionTables()
  if (code) {
    const matched = tables.find((t) => t.versionCode === code || t.id === code)
    if (matched) return matched
  }
  return tables.find((t) => t.status === 'active') ?? tables[0] ?? null
}

function validateAndSanitizeConversionRows(rows: VerifiedConversionRow[]): VerifiedConversionRow[] {
  if (rows.length === 0) {
    throw new StaffApiClientError('Bảng quy đổi phải có ít nhất 1 dòng quy đổi điểm.', 400)
  }

  const sanitizedRows = [...rows]
    .map((row, idx) => {
      const raw = Math.min(100, Math.max(0, Math.round(row.rawCorrectCount ?? idx)))
      return {
        rawCorrectCount: raw,
        correctCountLabel: row.correctCountLabel?.trim() || `${raw} câu đúng`,
        listeningScaledScore: row.listeningScaledScore,
        readingScaledScore: row.readingScaledScore,
      }
    })
    .sort((a, b) => a.rawCorrectCount - b.rawCorrectCount)

  const seenCounts = new Set<number>()
  for (const row of sanitizedRows) {
    if (seenCounts.has(row.rawCorrectCount)) {
      throw new StaffApiClientError(
        `Số câu đúng ${row.rawCorrectCount} bị trùng lặp trong bảng quy đổi.`,
        400,
      )
    }
    seenCounts.add(row.rawCorrectCount)
    if (
      row.listeningScaledScore < 5 ||
      row.listeningScaledScore > 495 ||
      row.listeningScaledScore % 5 !== 0 ||
      row.readingScaledScore < 5 ||
      row.readingScaledScore > 495 ||
      row.readingScaledScore % 5 !== 0
    ) {
      throw new StaffApiClientError(
        'Điểm quy đổi Listening và Reading ở mọi dòng phải trong khoảng 5–495 và chia hết cho 5.',
        400,
      )
    }
  }

  return sanitizedRows
}

export const toeicConfigApi = {
  async lookup(): Promise<{
    scales: Pick<ToeicScoreScaleVersion, 'id' | 'versionCode' | 'name' | 'totalMin' | 'totalMax' | 'status'>[]
    milestones: Pick<ToeicMilestoneRecord, 'id' | 'code' | 'label' | 'minScore' | 'maxScore'>[]
  }> {
    return {
      scales: readMockCollection(TOEIC_SCALES_MOCK_KEY, buildSeedScales).filter((s) => s.status === 'active'),
      milestones: readMockCollection(TOEIC_MILESTONES_MOCK_KEY, buildSeedMilestones).filter((m) => m.isActive),
    }
  },

  async listScales(): Promise<ToeicScoreScaleVersion[]> {
    await mockDelay(100)
    return readMockCollection(TOEIC_SCALES_MOCK_KEY, buildSeedScales)
  },

  async createDraftScale(
    input: Omit<ToeicScoreScaleVersion, 'id' | 'status' | 'updatedAt'>,
  ): Promise<ToeicScoreScaleVersion> {
    if (!input.name.trim()) {
      throw new StaffApiClientError('Vui lòng nhập Tên mô tả phiên bản thang điểm.', 400)
    }

    await mockDelay()
    const current = readMockCollection(TOEIC_SCALES_MOCK_KEY, buildSeedScales)
    const normalizedCode =
      input.versionCode.trim().toUpperCase() ||
      `SCALE-${Date.now().toString(36).toUpperCase()}`
    const dup = current.find((s) => s.versionCode.toUpperCase() === normalizedCode)
    if (dup) {
      throw new StaffApiClientError('Mã phiên bản thang điểm đã tồn tại.', 409)
    }
    const created: ToeicScoreScaleVersion = {
      ...input,
      id: createUniqueId('scale'),
      versionCode: normalizedCode,
      name: input.name.trim(),
      verifiedSource: input.verifiedSource?.trim() ?? '',
      changeReason: input.changeReason?.trim() ?? '',
      status: 'draft',
      updatedAt: new Date().toISOString(),
    }
    const next = [created, ...current]
    writeMockCollection(TOEIC_SCALES_MOCK_KEY, next)
    return created
  },

  async activateScaleVersion(id: string): Promise<ToeicScoreScaleVersion[]> {

    await mockDelay()
    const current = readMockCollection(TOEIC_SCALES_MOCK_KEY, buildSeedScales)
    const target = current.find((s) => s.id === id)
    if (!target) {
      throw new StaffApiClientError('Không tìm thấy phiên bản thang điểm.', 404)
    }

    const nowIso = new Date().toISOString()
    const todayDate = nowIso.slice(0, 10)
    const next = current.map((item) => {
      if (item.id === id) {
        return { ...item, status: 'active' as const, updatedAt: nowIso }
      }
      if (item.status === 'active') {
        return {
          ...item,
          status: 'archived' as const,
          effectiveTo: item.effectiveTo ?? todayDate,
          updatedAt: nowIso,
        }
      }
      return item
    })
    writeMockCollection(TOEIC_SCALES_MOCK_KEY, next)
    return next
  },

  async listConversionTables(): Promise<ScoreConversionTableVersion[]> {
    await mockDelay(100)
    return readConversionTables()
  },

  async registerVerifiedConversionTable(
    input: Omit<ScoreConversionTableVersion, 'id'>,
  ): Promise<ScoreConversionTableVersion> {
    if (!input.title.trim()) {
      throw new StaffApiClientError('Vui lòng nhập Tên bảng quy đổi.', 400)
    }
    const sanitizedRows = validateAndSanitizeConversionRows(input.rows)

    await mockDelay()
    const current = readConversionTables()
    const scales = readMockCollection(TOEIC_SCALES_MOCK_KEY, buildSeedScales)
    const activeScaleId =
      input.scaleVersionId.trim() ||
      scales.find((s) => s.status === 'active')?.id ||
      scales[0]?.id ||
      'scale-ets-lr-v1'
    const normalizedCode =
      input.versionCode.trim().toUpperCase() ||
      `CONV-${Date.now().toString(36).toUpperCase()}`
    if (current.some((c) => c.versionCode.toUpperCase() === normalizedCode)) {
      throw new StaffApiClientError(`Mã bảng quy đổi "${normalizedCode}" đã tồn tại.`, 409)
    }

    const created: ScoreConversionTableVersion = {
      ...input,
      id: createUniqueId('conv'),
      versionCode: normalizedCode,
      title: input.title.trim(),
      scaleVersionId: activeScaleId,
      verifiedSourceUrlOrCitation: input.verifiedSourceUrlOrCitation?.trim() ?? '',
      rows: sanitizedRows,
    }
    const next = [created, ...current]
    writeMockCollection(TOEIC_CONVERSIONS_MOCK_KEY, next)
    return created
  },

  async updateConversionTable(
    id: string,
    input: Pick<ScoreConversionTableVersion, 'title' | 'effectiveFrom' | 'rows'>,
  ): Promise<ScoreConversionTableVersion> {
    if (!input.title.trim()) {
      throw new StaffApiClientError('Vui lòng nhập Tên bảng quy đổi.', 400)
    }
    const sanitizedRows = validateAndSanitizeConversionRows(input.rows)

    await mockDelay()
    const current = readConversionTables()
    const idx = current.findIndex((c) => c.id === id)
    if (idx === -1) {
      throw new StaffApiClientError('Không tìm thấy bảng quy đổi điểm cần cập nhật.', 404)
    }

    const updated: ScoreConversionTableVersion = {
      ...current[idx]!,
      title: input.title.trim(),
      effectiveFrom: input.effectiveFrom,
      rows: sanitizedRows,
    }
    const next = [...current]
    next[idx] = updated
    writeMockCollection(TOEIC_CONVERSIONS_MOCK_KEY, next)
    return updated
  },

  async deleteConversionTable(id: string): Promise<ScoreConversionTableVersion[]> {
    await mockDelay()
    const current = readConversionTables()
    const target = current.find((c) => c.id === id)
    if (!target) {
      throw new StaffApiClientError('Không tìm thấy bảng quy đổi điểm cần xóa.', 404)
    }
    if (target.status === 'active') {
      throw new StaffApiClientError(
        'Không thể xóa bảng quy đổi đang áp dụng. Hãy kích hoạt bảng khác trước khi xóa.',
        409,
      )
    }

    const next = current.filter((c) => c.id !== id)
    writeMockCollection(TOEIC_CONVERSIONS_MOCK_KEY, next)
    return next
  },

  async activateConversionTable(id: string): Promise<ScoreConversionTableVersion[]> {
    await mockDelay()
    const current = readConversionTables()
    const target = current.find((c) => c.id === id)
    if (!target) {
      throw new StaffApiClientError('Không tìm thấy bảng quy đổi điểm cần kích hoạt.', 404)
    }
    if (target.rows.length === 0) {
      throw new StaffApiClientError('Không thể kích hoạt bảng quy đổi rỗng.', 400)
    }

    const next = current.map((item) => {
      if (item.id === id) {
        return { ...item, status: 'active' as const }
      }
      if (item.status === 'active') {
        return { ...item, status: 'archived' as const }
      }
      return item
    })
    writeMockCollection(TOEIC_CONVERSIONS_MOCK_KEY, next)
    return next
  },

  async listMilestones(): Promise<ToeicMilestoneRecord[]> {
    await mockDelay(100)
    return readMockCollection(TOEIC_MILESTONES_MOCK_KEY, buildSeedMilestones)
  },

  async upsertMilestone(
    input: Omit<ToeicMilestoneRecord, 'id' | 'updatedAt'> & { id?: string },
  ): Promise<ToeicMilestoneRecord> {
    const normalizedCode = input.code.trim().toUpperCase()
    if (!normalizedCode || !input.label.trim()) {
      throw new StaffApiClientError('Vui lòng nhập Mã mốc và Nhãn mốc mục tiêu.', 400)
    }
    if (input.maxScore < input.minScore) {
      throw new StaffApiClientError('Điểm tối đa phải lớn hơn hoặc bằng điểm tối thiểu.', 400)
    }

    const sanitized = {
      ...input,
      code: normalizedCode,
      label: input.label.trim(),
    }

    await mockDelay()
    const current = readMockCollection(TOEIC_MILESTONES_MOCK_KEY, buildSeedMilestones)
    if (current.some((m) => m.id !== input.id && m.code.toUpperCase() === normalizedCode)) {
      throw new StaffApiClientError(`Mã mốc mục tiêu "${normalizedCode}" đã tồn tại.`, 409)
    }

    const nowIso = new Date().toISOString()

    if (input.id) {
      const idx = current.findIndex((m) => m.id === input.id)
      if (idx === -1) {
        throw new StaffApiClientError('Không tìm thấy mốc mục tiêu TOEIC.', 404)
      }
      const updated: ToeicMilestoneRecord = {
        ...current[idx]!,
        ...sanitized,
        id: input.id,
        updatedAt: nowIso,
      }
      const next = [...current]
      next[idx] = updated
      writeMockCollection(TOEIC_MILESTONES_MOCK_KEY, next)
      return updated
    }

    const created: ToeicMilestoneRecord = {
      ...sanitized,
      id: createUniqueId('ms'),
      updatedAt: nowIso,
    }
    const next = [...current, created]
    writeMockCollection(TOEIC_MILESTONES_MOCK_KEY, next)
    return created
  },
}
