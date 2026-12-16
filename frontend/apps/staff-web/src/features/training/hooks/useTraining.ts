import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'

export function useTrainingQuery<T>(key: readonly unknown[], load: () => Promise<T>, enabled = true) {
  const { session } = useStaffAuth()
  return useQuery({
    queryKey: ['staff', 'training', session?.user.id, ...key],
    queryFn: load,
    enabled: enabled && !!session,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  })
}

export function useTrainingSave() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSettled: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['staff', 'training'] }),
        cache.invalidateQueries({ queryKey: ['staff', 'header-notifications'] }),
      ])
    },
  })
}
