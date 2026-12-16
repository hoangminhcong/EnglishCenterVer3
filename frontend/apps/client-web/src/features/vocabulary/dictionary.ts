import { clientRequest } from '@/features/auth/services/authService'

export interface LookupWordMeta {
  en: string
  ipa: string
  pos: string
}

export interface ParsedVocabEntry {
  en: string
  vi: string
  pos?: string
  ipa?: string
  synonyms?: string
  clue?: string
}

interface LookupResponse {
  entries: Record<string, LookupWordMeta>
}

interface ParseTextResponse {
  entries: ParsedVocabEntry[]
}

const metaCache = new Map<string, LookupWordMeta>()

function normalize(term: string) {
  return term.trim().toLowerCase().replaceAll('’', "'")
}

export async function lookupWordMeta(terms: string[]): Promise<Record<string, LookupWordMeta>> {
  const uniqueTerms = [...new Set(terms.map(t => t.trim()).filter(Boolean))]
  const result: Record<string, LookupWordMeta> = {}
  const missing: string[] = []

  for (const term of uniqueTerms) {
    const cached = metaCache.get(normalize(term))
    if (cached) {
      result[term] = { en: term, ipa: cached.ipa, pos: cached.pos }
    } else {
      missing.push(term)
    }
  }

  if (missing.length > 0) {
    const response = await clientRequest<LookupResponse>('POST', '/students/me/vocabulary/lookup', {
      terms: missing.slice(0, 100),
    })
    const entries = response?.entries ?? {}
    for (const term of missing) {
      const found = entries[term]
      const meta: LookupWordMeta = {
        en: term,
        ipa: found?.ipa ?? '',
        pos: found?.pos ?? '',
      }
      if (meta.ipa || meta.pos) {
        metaCache.set(normalize(term), meta)
      }
      result[term] = meta
    }
  }

  return result
}

export async function lookupReadings(terms: string[]): Promise<Record<string, string>> {
  const metas = await lookupWordMeta(terms)
  return Object.fromEntries(terms.map(term => {
    const trimmed = term.trim()
    return [term, metas[trimmed]?.ipa ?? '']
  }))
}

export async function parseVocabularyTextWithAi(rawText: string): Promise<ParsedVocabEntry[]> {
  const trimmed = rawText.trim()
  if (!trimmed) return []
  const response = await clientRequest<ParseTextResponse>('POST', '/students/me/vocabulary/parse-text', {
    rawText: trimmed.slice(0, 12000),
  })
  return response?.entries ?? []
}
