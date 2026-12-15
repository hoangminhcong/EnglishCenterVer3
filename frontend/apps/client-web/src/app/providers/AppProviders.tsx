import { useEffect, useState, type ReactNode } from 'react'
import { DEMO_STUDENT_SUPERVISION_KEY } from '@english-center/contracts'
import { authService, sessionKey } from '@/features/auth/services/authService'

export function AppProviders({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true
    const restore = async () => {
      await authService.restoreSession()
      if (active) setReady(true)
    }
    void restore()
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === sessionKey || event.key === DEMO_STUDENT_SUPERVISION_KEY) void restore()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', restore)
    return () => {
      active = false
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', restore)
    }
  }, [])
  return ready ? children : <p role="status">Đang mở trang...</p>
}
