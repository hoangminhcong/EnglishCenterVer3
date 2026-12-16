import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@/services/api/queryClient'
import { RouterProvider } from 'react-router-dom'
import { AppProviders } from '@/app/providers/AppProviders'
import { router } from '@/app/router'

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProviders><RouterProvider router={router} /></AppProviders>
    </QueryClientProvider>
  )
}
