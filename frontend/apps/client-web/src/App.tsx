import { connectStaffDemo } from '@/services/api/portalSync'
import { DEMO_ENROLLMENTS_PREFIX } from '@english-center/contracts'
import { useEffect } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@/services/api/queryClient'
import { RouterProvider } from 'react-router-dom'
import { AppProviders } from '@/app/providers/AppProviders'
import { router } from '@/app/router'

const publicDataKeys: Record<string, readonly string[]> = {
  ec_staff_mock_news_v6: ['news'],
  ec_staff_mock_achievements_v6: ['public', 'achievements'],
  ec_staff_mock_courses_v6: ['courses'],
  ec_demo_public_tests: ['test-online'],
}

export default function App() {
  useEffect(connectStaffDemo, [])
  useEffect(() => {
    function refreshPublishedData(event: StorageEvent) {
      if (event.storageArea !== localStorage) return
      if (!event.key) {
        void queryClient.invalidateQueries()
        return
      }
      if (event.key.startsWith(DEMO_ENROLLMENTS_PREFIX)) {
        void queryClient.resetQueries({ queryKey: ['student-portal'] })
        return
      }
      const queryKey = publicDataKeys[event.key]
      if (queryKey) void queryClient.invalidateQueries({ queryKey })
    }
    window.addEventListener('storage', refreshPublishedData)
    return () => window.removeEventListener('storage', refreshPublishedData)
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <AppProviders><RouterProvider router={router} /></AppProviders>
    </QueryClientProvider>
  )
}
