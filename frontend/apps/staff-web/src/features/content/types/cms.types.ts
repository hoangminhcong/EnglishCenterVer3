import type { ManagedAchievementRecord as Achievement, ManagedNewsRecord as News, JobEmploymentType, JobPostStatus } from '@english-center/contracts'
import type { CenterInfoSettings } from '@/config/center.config'

export type { CenterInfoSettings, JobEmploymentType, JobPostStatus }

export interface ManagedBranchRecord {
  id: string
  name: string
  shortLabel: string
  studyMode: 'Offline' | 'Online'
  city: string
  district: string
  address: string
  phone: string
  email: string
  workingHours: string
  lat: number
  lng: number
  image?: string
  mapUrl: string
  isActive: boolean
  showOnMap: boolean
  showInSchedule: boolean
  displayOrder: number
}

export type BranchOption = Pick<ManagedBranchRecord, 'id' | 'name' | 'shortLabel' | 'studyMode' | 'address' | 'isActive'>

export type AdminBranch = Omit<ManagedBranchRecord, 'lat' | 'lng' | 'image' | 'mapUrl'> & {
  code: string
  lat: number | null
  lng: number | null
  imageUrl: string | null
  googleMapsUrl: string
}

export type { StructuredContentBlock, AchievementVisibilityStatus } from '@english-center/contracts'
export type NewsPublishStatus = 'draft' | 'published' | 'archived'
export type ManagedNewsRecord = Omit<News, 'status' | 'author' | 'thumbnail'> & {
  status: NewsPublishStatus
  authorName: string
  thumbnailUrl: string
}
export type NewsInput = Omit<ManagedNewsRecord, 'id' | 'updatedAt'> & { id?: string; updatedAt?: string }
export type ManagedAchievementRecord = Omit<Achievement, 'courseId'> & {
  courseId?: string | null
  listeningScore: number
  readingScore: number
}
export type AchievementInput = Omit<ManagedAchievementRecord, 'id' | 'slug' | 'totalScore' | 'updatedAt'> & {
  id?: string
  updatedAt?: string
}

export interface ManagedJobRecord {
  id: string
  slug: string
  title: string
  position: string
  type: JobEmploymentType
  quantity: number
  branchId: string
  branchLabel: string
  salary: string
  deadline: string
  applicationEmail: string
  image?: string
  excerpt: string
  description: string[]
  requirements: string[]
  benefits: string[]
  status: JobPostStatus
  updatedAt: string
}
