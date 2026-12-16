import { staffRequest } from '@/features/auth/services/authService'
import type { AdminBranch, CenterInfoSettings, ManagedAchievementRecord, ManagedNewsRecord, NewsInput, AchievementInput } from '../types/cms.types'

const cms = '/staff/cms'
type CenterDto = Omit<CenterInfoSettings, 'social' | 'updatedBy'> & {
  socialLinks: Partial<CenterInfoSettings['social']>
  updatedBy?: string | null
}

function center({ socialLinks, updatedBy, workingHours, ...rest }: CenterDto): CenterInfoSettings {
  return {
    ...rest, updatedBy: updatedBy ?? '',
    workingHours: workingHours.map(slot => ({ ...slot, note: slot.note ?? '' })),
    social: {
      facebook: socialLinks.facebook ?? '', zalo: socialLinks.zalo ?? '', messenger: socialLinks.messenger ?? '',
      instagram: socialLinks.instagram ?? '', youtube: socialLinks.youtube ?? '', tiktok: socialLinks.tiktok ?? '',
    },
  }
}

function save<T>(collection: string, id: string | undefined, body: unknown) {
  const path = cms + '/' + collection
  return id ? staffRequest<T>('PUT', path + '/' + encodeURIComponent(id), body)
    : staffRequest<T>('POST', path, body)
}

export function formatAnonymizedStudentName(fullName: string, anonymize: boolean): string {
  if (!anonymize) return fullName
  const parts = fullName.trim().split(/\s+/)
  if (parts.length <= 1) return fullName
  const first = parts[0] ?? ''
  const last = parts[parts.length - 1] ?? ''
  const middleInitials = parts
    .slice(1, -1)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(' ')
  return [first, middleInitials, `${last.charAt(0).toUpperCase()}.`].filter(Boolean).join(' ')
}

export const cmsApi = {
  getCenterInfo: async () => center(await staffRequest<CenterDto>('GET', cms + '/center-info')),
  async updateCenterInfo(input: CenterInfoSettings) {
    const { social, updatedBy: _actor, ...settings } = input
    return center(await staffRequest<CenterDto>('PUT', cms + '/center-info', { ...settings, socialLinks: social }))
  },
  listBranches: () => staffRequest<AdminBranch[]>('GET', cms + '/branches'),
  upsertBranch({ id, ...fields }: AdminBranch) {
    return save<AdminBranch>('branches', id, fields)
  },
  listNews: () => staffRequest<ManagedNewsRecord[]>('GET', cms + '/news'),
  upsertNews({ id, ...fields }: NewsInput) {
    return save<ManagedNewsRecord>('news', id, { ...fields, slug: fields.slug || undefined })
  },
  listAchievements: () => staffRequest<ManagedAchievementRecord[]>('GET', cms + '/achievements'),
  upsertAchievement(input: AchievementInput) {
    const { studentFullName, anonymizeName, courseId, courseName, examYear, listeningScore, readingScore,
      certificateImageUrl, shareQuote, publicConsentGranted, status, publishedDate, updatedAt } = input
    return save<ManagedAchievementRecord>('achievements', input.id, {
      studentFullName, anonymizeName, courseId, courseName, examYear, listeningScore, readingScore,
      certificateImageUrl, shareQuote, publicConsentGranted, status, publishedDate, updatedAt,
    })
  },
}
