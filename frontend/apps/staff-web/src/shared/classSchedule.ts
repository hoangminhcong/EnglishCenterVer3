import type { CenterClassOfferingDto } from '@english-center/contracts'

function parseMinutes(hhmm: string): number | null {
  const parts = hhmm.trim().split(':')
  if (parts.length !== 2) return null
  const h = Number(parts[0])
  const m = Number(parts[1])
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return h * 60 + m
}

function extractDayTokens(studyDays: string): string[] {
  const lower = studyDays.toLowerCase()
  const tokens = new Set<string>()
  for (const m of lower.matchAll(/(?:thứ|thu|t)\s*([2-7])\b/g)) {
    tokens.add(`thứ${m[1]}`)
  }
  for (const m of lower.matchAll(/(?:^|[\s,\-/])([2-7])(?=$|[\s,\-/])/g)) {
    tokens.add(`thứ${m[1]}`)
  }
  if (/\bcn\b|chủ\s*nhật|chu\s*nhat/.test(lower)) {
    tokens.add('chủnhật')
  }
  return Array.from(tokens)
}

export function checkClassScheduleConflict(
  candidate: CenterClassOfferingDto,
  existingClasses: readonly CenterClassOfferingDto[],
): CenterClassOfferingDto | null {
  const candDays = extractDayTokens(candidate.studyDays)
  const candStart = parseMinutes(candidate.startTime)
  const candEnd = parseMinutes(candidate.endTime)
  if (candDays.length === 0 || candStart === null || candEnd === null) return null

  for (const other of existingClasses) {
    if (other.id === candidate.id) continue
    if (candidate.endDate && other.startDate > candidate.endDate) continue
    if (other.endDate && candidate.startDate > other.endDate) continue

    const otherDays = extractDayTokens(other.studyDays)
    const shareDay = candDays.some((d) => otherDays.includes(d))
    if (!shareDay) continue

    const oStart = parseMinutes(other.startTime)
    const oEnd = parseMinutes(other.endTime)
    if (oStart === null || oEnd === null) continue

    if (candStart < oEnd && oStart < candEnd) {
      return other
    }
  }
  return null
}
