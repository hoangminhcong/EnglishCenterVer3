import { staffRequest } from '@/features/auth/services/authService'
import type {
  ScoreConversionTableVersion,
  VerifiedConversionRow,
} from '@/features/toeic-config/types/toeicConfig.types'

const BASE = '/staff/config/toeic/conversions'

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

function serializeRows(rows: VerifiedConversionRow[]) {
  return rows.map((row, idx) => {
    const raw = Math.min(100, Math.max(0, Math.round(row.rawCorrectCount ?? idx)))
    return {
      rawCorrectCount: raw,
      correctCountLabel: row.correctCountLabel?.trim() || `${raw} câu đúng`,
      listeningScaledScore: row.listeningScaledScore,
      readingScaledScore: row.readingScaledScore,
    }
  })
}

export const toeicConfigApi = {
  listConversionTables: () => staffRequest<ScoreConversionTableVersion[]>('GET', BASE),

  registerVerifiedConversionTable: (
    input: Pick<ScoreConversionTableVersion, 'title' | 'effectiveFrom' | 'rows'>,
  ) =>
    staffRequest<ScoreConversionTableVersion>('POST', BASE, {
      title: input.title.trim(),
      effectiveFrom: input.effectiveFrom,
      rows: serializeRows(input.rows),
    }),

  updateConversionTable: (
    id: string,
    input: Pick<ScoreConversionTableVersion, 'title' | 'effectiveFrom' | 'rows'>,
  ) =>
    staffRequest<ScoreConversionTableVersion>('PUT', `${BASE}/${encodeURIComponent(id)}`, {
      title: input.title.trim(),
      effectiveFrom: input.effectiveFrom,
      rows: serializeRows(input.rows),
    }),

  deleteConversionTable: (id: string) =>
    staffRequest<void>('DELETE', `${BASE}/${encodeURIComponent(id)}`),

  activateConversionTable: (id: string) =>
    staffRequest<ScoreConversionTableVersion>('POST', `${BASE}/${encodeURIComponent(id)}/activate`),
}
