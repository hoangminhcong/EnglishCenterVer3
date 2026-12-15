import type { MediaRef } from '@/shared/types/media.types'

export type MaterialFormat = 'PDF' | 'DOCX' | 'PPTX' | 'XLSX' | 'Audio' | 'Video' | 'Image'

export type MaterialAccessScope =
  | 'public_web'
  | 'all_students'
  | 'by_course'
  | 'by_class'

export type LearningContentStatus = 'draft' | 'published' | 'hidden' | 'archived'

export interface ManagedMaterialRecord {
  id: string
  code: string
  slug: string
  title: string
  description: string
  publicCategory: 'listening-reading' | 'exam-review' | 'internal-only'
  format: MaterialFormat
  accessScope: MaterialAccessScope
  courseId?: string
  classId?: string
  targetRefLabel: string
  media: MediaRef | null
  status: LearningContentStatus
  updatedAt: string
}
