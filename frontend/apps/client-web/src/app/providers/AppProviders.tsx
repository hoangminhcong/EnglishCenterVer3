import { watchSession } from '@english-center/api-client'
import { useEffect, useState, type ReactNode } from 'react'
import { authService, CLIENT_AUTH_SYNC_EVENT, sessionKey } from '@/features/auth/services/authService'

export function AppProviders({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true
    const restore = async () => {
      await authService.restoreSession()
      if (active) setReady(true)
    }
    void restore()
    const stop = watchSession(sessionKey, CLIENT_AUTH_SYNC_EVENT, () => { void authService.restoreSession(true) })
    return () => {
      active = false
      stop()
    }
  }, [])
  return ready ? children : <p role="status">Đang mở trang...</p>
}
