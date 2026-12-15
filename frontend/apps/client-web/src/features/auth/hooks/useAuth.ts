import { useCallback, useSyncExternalStore } from 'react'
import {
  authService,
  authSessionStore,
} from '@/features/auth/services/authService'

export function useAuth() {
  // [ĐĂNG NHẬP FE - Bước 6.1] Lắng nghe thay đổi từ authSessionStore (cập nhật tức thì sau đăng nhập / đăng xuất)
  const user = useSyncExternalStore(authSessionStore.subscribe, authSessionStore.getCurrentUser, () => null)

  const logout = useCallback(async () => {
    await authService.logout()
  }, [])

  const isStudent = Boolean(user)

  return {
    user,
    isAuthenticated: isStudent,
    isStudent,
    logout,
  }
}
