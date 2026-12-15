import { useEffect, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { staffQueryClient } from '@/services/api/queryClient'
import { StaffAuthProvider } from '@/features/auth/context/StaffAuthProvider'
import { ToastProvider } from '@/shared/feedback/ToastProvider'
import { CurrentTimeProvider } from '@/shared/time/CurrentTimeProvider'

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => {
    const workflowKeys = new Set(['ec_role_workflows_v1', 'ec_client_sample_consultations', 'ec_staff_mock_courses_v6', 'ec_staff_course_combos_v1'])
    const reloadWorkflow = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return
      if (!event.key || event.key === 'ec_demo_student_directory') {
        void staffQueryClient.invalidateQueries({ queryKey: ['registration-preview'] })
      }
      if (!event.key || workflowKeys.has(event.key)) {
        void staffQueryClient.invalidateQueries({ queryKey: ['workflow'] })
      }
    }
    window.addEventListener('storage', reloadWorkflow)
    return () => window.removeEventListener('storage', reloadWorkflow)
  }, [])
  return (
    <QueryClientProvider client={staffQueryClient}>
      <CurrentTimeProvider>
        <ToastProvider>
          <StaffAuthProvider>{children}</StaffAuthProvider>
        </ToastProvider>
      </CurrentTimeProvider>
    </QueryClientProvider>
  )
}
