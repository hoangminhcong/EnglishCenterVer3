import { publicApiClient } from '@/services/api/httpClient'

interface AchievementApiRecord {
  id: string
  slug: string
  studentFullName: string
  anonymizeName: boolean
  courseId: string | null
  courseName: string
  examYear: number
  listeningScore: number
  readingScore: number
  totalScore: number
  certificateImageUrl: string
  shareQuote: string
  publicConsentGranted: boolean
  status: 'draft' | 'published' | 'hidden' | 'archived'
  publishedDate: string
  updatedAt: string
}

export interface PublishedAchievementItem {
  id: string
  slug: string
  displayStudentName: string
  courseId?: string
  courseName?: string
  examYear: number
  listeningScore: number
  readingScore: number
  totalScore: number
  certificateImageUrl?: string
  shareQuote?: string
  publishedDate: string
}

export async function getPublishedAchievements(): Promise<PublishedAchievementItem[]> {
  const rows = await publicApiClient.get<AchievementApiRecord[]>('/public/achievements')
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    displayStudentName: r.studentFullName,
    courseId: r.courseId ?? undefined,
    courseName: r.courseName || undefined,
    examYear: r.examYear,
    listeningScore: r.listeningScore,
    readingScore: r.readingScore,
    totalScore: r.totalScore,
    certificateImageUrl: r.certificateImageUrl || undefined,
    shareQuote: r.shareQuote || undefined,
    publishedDate: r.publishedDate,
  }))
}
