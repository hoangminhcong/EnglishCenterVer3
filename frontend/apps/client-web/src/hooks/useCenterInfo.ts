import { useQuery } from '@tanstack/react-query'
import type { PublicCenterInfoDto } from '@english-center/contracts'
import { centerInfo } from '@/config/center-info'

const info: PublicCenterInfoDto = {
  ...centerInfo,
  workingHours: centerInfo.workingHours.map(({ label, time, note }) => ({ label, hours: time + ' · ' + note })),
  copyrightText: 'English Center',
}

export function useCenterInfo() {
  return useQuery({ queryKey: ['public', 'center-info'], queryFn: () => info })
}
