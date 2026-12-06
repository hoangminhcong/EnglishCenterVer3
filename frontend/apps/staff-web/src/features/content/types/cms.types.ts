import type { JobEmploymentType, JobPostStatus } from '@english-center/contracts'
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

export type {
  NewsPublishStatus, ManagedNewsRecord, StructuredContentBlock,
  AchievementInput, AchievementVisibilityStatus, ManagedAchievementRecord,
} from '@english-center/contracts'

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
