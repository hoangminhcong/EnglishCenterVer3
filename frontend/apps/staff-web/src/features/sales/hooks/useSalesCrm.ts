import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { salesApi } from '@/features/sales/services/salesApi'

export function useSalesQuery<T>(key: readonly unknown[], fetchData: () => Promise<T>, enabled = true) {
  const { session } = useStaffAuth()
  return useQuery({
    queryKey: ['staff', 'sales', session?.user.id, ...key],
    queryFn: fetchData,
    enabled: enabled && !!session,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: ['registrations', 'registration', 'registration-leads', 'options'].includes(String(key[0])),
    gcTime: key[0] === 'registration' || key[0] === 'preview' ? 0 : undefined,
  })
}

export function useSalesLeads(bucket: string, q: string, page: number, enabled = true) {
  return useSalesQuery(['leads', bucket, q, page], () => salesApi.leads({ bucket, q, page }), enabled)
}

export function useRegistrationLeads(q: string, page: number, edit: string, enabled: boolean) {
  const params = { bucket: 'MINE', q, page, availableOnly: true, registrationId: edit || undefined }
  return useSalesQuery(['registration-leads', params], () => salesApi.leads(params), enabled)
}

export function useSalesSave() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['staff', 'sales'], predicate: q => q.queryKey[3] !== 'preview' }),
        cache.invalidateQueries({ queryKey: ['staff', 'header-notifications'] }),
        cache.invalidateQueries({ queryKey: ['staff', 'courses', 'promotions'] }),
      ])
    },
  })
}
