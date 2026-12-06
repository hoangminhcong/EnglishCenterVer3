export interface WorkingHourSlot {
  id: string
  label: string
  time: string
  note: string
}

export interface CenterSocialLinks {
  facebook: string
  zalo: string
  messenger: string
  instagram: string
  youtube: string
  tiktok: string
}

export interface CenterInfoSettings {
  name: string
  slogan: string
  intro: string
  hotline: string
  email: string
  address: string
  workingHours: WorkingHourSlot[]
  social: CenterSocialLinks
  copyrightText: string
  updatedAt: string
  updatedBy: string
}

export function displayOrPlaceholder(
  value: string | null | undefined,
  fallback = 'Chưa thiết lập',
): string {
  const trimmed = value?.trim()
  return trimmed ? trimmed : fallback
}
