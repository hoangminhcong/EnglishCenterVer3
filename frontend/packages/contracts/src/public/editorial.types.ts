export type NewsPublishStatus = 'published' | 'archived'

export type StructuredContentBlock =
  | { id: string; type: 'heading'; text: string }
  | { id: string; type: 'paragraph'; text: string }
  | { id: string; type: 'list'; items: string[] }
  | { id: string; type: 'image'; src: string; alt: string; caption?: string }
  | { id: string; type: 'link'; label: string; href: string }

export interface ManagedNewsRecord {
  id: string
  slug: string
  title: string
  excerpt: string
  category: string
  thumbnail: string
  blocks: StructuredContentBlock[]
  status: NewsPublishStatus
  publishedDate: string
  author: string
  updatedAt: string
}

export type AchievementVisibilityStatus = 'draft' | 'published' | 'hidden' | 'archived'

export type AchievementInput = Omit<ManagedAchievementRecord, 'id' | 'updatedAt'> & {
  id?: string
  updatedAt?: string
}

export interface ManagedAchievementRecord {
  id: string
  slug: string
  studentFullName: string
  anonymizeName?: boolean
  courseId?: string
  courseName?: string
  examYear: number
  listeningScore?: number
  readingScore?: number
  totalScore: number
  certificateImageUrl: string
  shareQuote?: string
  publicConsentGranted?: boolean
  consentNote?: string
  status: AchievementVisibilityStatus
  publishedDate: string
  updatedAt: string
}
