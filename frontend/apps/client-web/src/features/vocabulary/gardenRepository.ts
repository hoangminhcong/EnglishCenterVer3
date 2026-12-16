import { clientRequest } from '@/features/auth/services/authService'
import { shiftIsoYmd } from '@english-center/utils'

export interface VocabEntryInput {
  en: string
  vi: string
  pos?: string
  ipa?: string | null
  synonyms?: string
  clue?: string
}

export interface VocabWord {
  id: string
  potId: string
  en: string
  vi: string
  pos: string
  ipa: string
  synonyms: string
  clue: string
  batch: number
  level: number
}

export type PlantDesign = 'tulip-amber' | 'tulip-coral' | 'bluebell' | 'lavender' | 'cactus'
export type CourseImage = 'flower-bed' | 'flower-shelf' | 'seedling'

export interface VocabPotSummary {
  id: string
  title: string
  plantDesign: PlantDesign
  total: number
  bloomed: number
  learnedSteps: number
  best: number
  reviewWins: number
  nextWitherAt: string | null
}

export interface VocabCourseSummary {
  id: string
  title: string
  image: CourseImage
  pots: VocabPotSummary[]
}

export interface VocabActivity {
  day: string
  streak: number
  longestStreak?: number
}

export interface VocabularyLibrary {
  courses: VocabCourseSummary[]
  activity: VocabActivity | null
}

interface AppendWordsResponse {
  addedCount: number
  words: VocabWord[]
}

interface ProgressResponse {
  pot: VocabPotSummary
  activity: VocabActivity
}

type Scope = 'course' | 'pot'

export const gardenDesigns = [
  { title: 'Từ vựng TOEIC', image: 'flower-bed' },
  { title: 'Từ vựng Giao tiếp', image: 'flower-shelf' },
  { title: 'Từ vựng IELTS', image: 'seedling' },
] as const

export function currentStreak(activity: VocabActivity | null | undefined, today: string) {
  if (activity && (activity.day === today || activity.day === shiftIsoYmd(today, -1))) return activity.streak
  return 0
}

function titleOf(value: string) {
  const title = value.trim()
  if (!title || title.length > 120) throw new Error('Nhập tên từ 1 đến 120 ký tự.')
  return title
}

function resolveCourseImage(title: string, image?: CourseImage): CourseImage {
  if (image) return image
  const lower = title.toLocaleLowerCase('vi')
  const matched = gardenDesigns.find(d => d.title.toLocaleLowerCase('vi') === lower)
  if (matched) return matched.image
  if (lower.includes('giao tiếp') || lower.includes('giao tiep')) return 'flower-shelf'
  if (lower.includes('ielts')) return 'seedling'
  return 'flower-bed'
}

function sanitizeEntries(entries: VocabEntryInput[]) {
  return entries.map(w => {
    const en = w.en.trim()
    const vi = w.vi.trim()
    if (!en || !vi) throw new Error('Mỗi từ cần có tiếng Anh và nghĩa tiếng Việt.')
    return {
      en,
      vi,
      pos: w.pos?.trim() || '',
      ipa: w.ipa?.trim() || '',
      synonyms: w.synonyms?.trim() || '',
      clue: w.clue?.trim() || '',
    }
  })
}

export function createGardenRepository(_studentId?: string) {
  return {
    async listCourses(): Promise<VocabCourseSummary[]> {
      const library = await clientRequest<VocabularyLibrary>('GET', '/students/me/vocabulary/library')
      return library.courses
    },

    async getLibrary(): Promise<VocabularyLibrary> {
      return clientRequest<VocabularyLibrary>('GET', '/students/me/vocabulary/library')
    },

    async listWords(potId: string): Promise<VocabWord[]> {
      return clientRequest<VocabWord[]>(
        'GET',
        '/students/me/vocabulary/pots/' + encodeURIComponent(potId) + '/words',
      )
    },

    async createCourse(title: string, image?: CourseImage): Promise<string> {
      const cleanTitle = titleOf(title)
      const created = await clientRequest<VocabCourseSummary>('POST', '/students/me/vocabulary/courses', {
        title: cleanTitle,
        image: resolveCourseImage(cleanTitle, image),
      })
      return created.id
    },

    async createPot(courseId: string, title: string, entries: VocabEntryInput[]): Promise<string> {
      const created = await clientRequest<VocabPotSummary>(
        'POST',
        '/students/me/vocabulary/courses/' + encodeURIComponent(courseId) + '/pots',
        {
          title: titleOf(title),
          entries: sanitizeEntries(entries),
        },
      )
      return created.id
    },

    async appendWords(potId: string, entries: VocabEntryInput[]): Promise<number> {
      const result = await clientRequest<AppendWordsResponse>(
        'POST',
        '/students/me/vocabulary/pots/' + encodeURIComponent(potId) + '/words',
        {
          entries: sanitizeEntries(entries),
        },
      )
      return result.addedCount
    },

    async rename(scope: Scope, id: string, title: string): Promise<void> {
      const segment = scope === 'course' ? 'courses' : 'pots'
      await clientRequest<unknown>(
        'PATCH',
        '/students/me/vocabulary/' + segment + '/' + encodeURIComponent(id),
        { title: titleOf(title) },
      )
    },

    async remove(scope: Scope, id: string): Promise<void> {
      const segment = scope === 'course' ? 'courses' : 'pots'
      await clientRequest<void>(
        'DELETE',
        '/students/me/vocabulary/' + segment + '/' + encodeURIComponent(id),
      )
    },

    async setSynonyms(wordId: string, synonyms: string): Promise<VocabWord> {
      return clientRequest<VocabWord>(
        'PATCH',
        '/students/me/vocabulary/words/' + encodeURIComponent(wordId),
        { synonyms: synonyms.trim() },
      )
    },

    async recordPractice(completedAt = Date.now()): Promise<VocabActivity> {
      return clientRequest<VocabActivity>('POST', '/students/me/vocabulary/activity', {
        completedAt: new Date(completedAt).toISOString(),
      })
    },

    async saveRound(potId: string, round: number, wordIds: string[], completedAt = Date.now()): Promise<ProgressResponse> {
      return clientRequest<ProgressResponse>(
        'POST',
        '/students/me/vocabulary/pots/' + encodeURIComponent(potId) + '/study-rounds',
        {
          round,
          wordIds,
          completedAt: new Date(completedAt).toISOString(),
        },
      )
    },

    async saveSpeed(
      potId: string,
      score: number,
      answeredCount: number,
      attemptId: string,
      completedAt = Date.now(),
    ): Promise<ProgressResponse | void> {
      if (answeredCount < 1) return
      return clientRequest<ProgressResponse>(
        'POST',
        '/students/me/vocabulary/pots/' + encodeURIComponent(potId) + '/speed-reviews',
        {
          attemptId,
          score,
          answeredCount,
          completedAt: new Date(completedAt).toISOString(),
        },
      )
    },

    async reschedule(potId: string, nextWitherAt: string): Promise<VocabPotSummary> {
      return clientRequest<VocabPotSummary>(
        'PATCH',
        '/students/me/vocabulary/pots/' + encodeURIComponent(potId) + '/schedule',
        { nextWitherAt: new Date(nextWitherAt).toISOString() },
      )
    },
  }
}
