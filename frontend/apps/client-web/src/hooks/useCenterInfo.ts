import { useQuery } from '@tanstack/react-query'
import type { PublicCenterInfoDto } from '@english-center/contracts'
import { centerInfo as fallbackCenterInfo } from '@/config/center-info'
import { publicApiClient } from '@/services/api/httpClient'

interface CenterInfoApiResponse {
  name: string
  slogan: string
  intro: string
  hotline: string
  email: string
  address: string
  workingHours: { id: string; label: string; time: string; note?: string | null }[]
  socialLinks: {
    facebook?: string | null
    zalo?: string | null
    messenger?: string | null
    instagram?: string | null
    youtube?: string | null
    tiktok?: string | null
  }
  copyrightText: string
}

async function fetchPublicCenterInfo(): Promise<PublicCenterInfoDto> {
  const data = await publicApiClient.get<CenterInfoApiResponse>('/public/center-info')
  const digits = (data.hotline || '').replace(/[^\d+]/g, '')
  const social = data.socialLinks ?? {}
  return {
    name: data.name,
    slogan: data.slogan,
    hotline: data.hotline,
    hotlineHref: digits ? `tel:${digits}` : '',
    email: data.email,
    address: data.address,
    workingHours: (data.workingHours ?? []).map(({ label, time, note }) => ({
      label,
      hours: note ? `${time} · ${note}` : time,
    })),
    social: {
      facebook: social.facebook ?? '',
      zalo: social.zalo ?? '',
      messenger: social.messenger ?? '',
      instagram: social.instagram ?? '',
      youtube: social.youtube ?? '',
      tiktok: social.tiktok ?? '',
    },
    fanpage: {
      ...fallbackCenterInfo.fanpage,
      coverTitle: data.slogan || fallbackCenterInfo.fanpage.coverTitle,
    },
    copyrightText: data.copyrightText || data.name,
  }
}

export function useCenterInfo() {
  return useQuery({
    queryKey: ['public', 'center-info'],
    queryFn: fetchPublicCenterInfo,
  })
}
