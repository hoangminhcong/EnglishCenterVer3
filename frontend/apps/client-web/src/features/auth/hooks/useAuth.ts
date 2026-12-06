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

  // Xác nhận phiên hợp lệ của học viên đang hoạt động trên Cổng Học viên
  const isStudent = Boolean(
    user &&
      user.accountType === 'STUDENT' &&
      user.portal === 'CLIENT' &&
      user.accountStatus === 'ACTIVE',
  )

  return {
    user,
    isAuthenticated: isStudent,
    isStudent,
    logout,
  }
}
