import { useQuery } from '@tanstack/react-query'
import { publicApiClient } from '@/services/api/httpClient'

interface SiteMedia {
  assets: Record<string, string>
  testSlug: string | null
  testTitle: string | null
}

export function useSiteMedia(enabled = true) {
  return useQuery({
    queryKey: ['public', 'site-media'],
    queryFn: () => publicApiClient.get<SiteMedia>('/public/site-media'),
    staleTime: 5 * 60 * 1000,
    enabled,
  })
}
