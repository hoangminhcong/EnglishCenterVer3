import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type {
  AuthenticatedStaffSessionDto,
  ChangeOwnStaffPasswordRequestDto,
  CompleteFirstLoginPasswordRequestDto,
  PermissionCode,
  StaffLoginOutcomeDto,
  StaffLoginRequestDto,
  StaffOwnProfileBundleDto,
  UpdateOwnStaffProfileRequestDto,
} from '@english-center/contracts'
import { staffQueryClient } from '@/services/api/queryClient'
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from '@/services/permissions/permissions.config'
import { projectSessionToStaffUser } from '@/types/rbac.types'
import { StaffAuthContext } from '@/features/auth/context/staffAuthContextInstance'
import {
  STAFF_AUTH_EXPIRED,
  STAFF_AUTH_SYNC_EVENT,
  authService,
} from '@/features/auth/services/authService'

export function StaffAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthenticatedStaffSessionDto | null>(null)
  const [isInitializing, setIsInitializing] = useState<boolean>(true)

  const currentIdentity = useRef<string | undefined>(undefined)
  const applySession = useCallback((resolved: AuthenticatedStaffSessionDto | null) => {
    const identity = resolved && JSON.stringify([resolved.user.id, resolved.role, resolved.permissions, resolved.scopes])
    if (currentIdentity.current !== (identity ?? undefined)) staffQueryClient.clear()
    currentIdentity.current = identity ?? undefined
    setSession(resolved)
  }, [])

  const [sessionError, setSessionError] = useState('')
  const refreshPermissionsSession = useCallback(async () => {
    const resolved = await authService.getCurrentSession()
    applySession(resolved)
    return resolved
  }, [applySession])

  useEffect(() => {
    let active = true
    authService
      .getCurrentSession()
      .then((resolved) => {
        if (active) applySession(resolved)
      })
      .catch((error: Error) => { if (active) setSessionError(error.message) })
      .finally(() => {
        if (active) setIsInitializing(false)
      })

    const handleSync = () => {
      void authService.getCurrentSession().then((resolved) => {
        if (active) {
          applySession(resolved)
          if (!resolved) {
            staffQueryClient.clear()
          }
        }
      }).catch((error: Error) => { if (active) setSessionError(error.message) })
    }

    const expired = () => applySession(null)
    window.addEventListener(STAFF_AUTH_EXPIRED, expired)
    window.addEventListener('focus', handleSync)
    window.addEventListener(STAFF_AUTH_SYNC_EVENT, handleSync)
    return () => {
      active = false
      window.removeEventListener(STAFF_AUTH_EXPIRED, expired)
      window.removeEventListener('focus', handleSync)
      window.removeEventListener(STAFF_AUTH_SYNC_EVENT, handleSync)
    }
  }, [applySession])

  const login = useCallback(
    async (input: StaffLoginRequestDto): Promise<StaffLoginOutcomeDto> => {
      staffQueryClient.clear()
      const outcome = await authService.login(input)
      if (outcome.outcome === 'AUTHENTICATED') {
        applySession(outcome.session)
      } else {
        applySession(null)
      }
      return outcome
    },
    [applySession],
  )

  const completeFirstLoginPassword = useCallback(
    async (
      input: CompleteFirstLoginPasswordRequestDto,
    ): Promise<AuthenticatedStaffSessionDto> => {
      staffQueryClient.clear()
      const activatedSession = await authService.completeFirstLoginPassword(input)
      applySession(activatedSession)
      return activatedSession
    },
    [applySession],
  )

  const updateOwnProfile = useCallback(
    async (input: UpdateOwnStaffProfileRequestDto): Promise<StaffOwnProfileBundleDto> => {
      const updated = await authService.updateOwnProfile(input)
      applySession(updated.session)
      void staffQueryClient.invalidateQueries({ queryKey: ['staff', 'accounts'] })
      return updated
    },
    [applySession],
  )

  const changeOwnPassword = useCallback(
    async (input: ChangeOwnStaffPasswordRequestDto): Promise<void> => {
      await authService.changeOwnPassword(input)
      void staffQueryClient.invalidateQueries({ queryKey: ['staff', 'accounts'] })
    },
    [],
  )

  const logout = useCallback(async () => {
    try { await authService.logout() } finally {
      staffQueryClient.clear()
      applySession(null)
    }
  }, [applySession])

  const user = useMemo(
    () => (session ? projectSessionToStaffUser(session) : null),
    [session],
  )

  const can = useCallback((perm: PermissionCode) => hasPermission(session, perm), [session])
  const canAny = useCallback(
    (perms: readonly PermissionCode[]) => hasAnyPermission(session, perms),
    [session],
  )
  const canAll = useCallback(
    (perms: readonly PermissionCode[]) => hasAllPermissions(session, perms),
    [session],
  )

  const value = useMemo(
    () => ({
      session,
      user,
      isAuthenticated: Boolean(session),
      isInitializing,
      login,
      completeFirstLoginPassword,
      updateOwnProfile,
      changeOwnPassword,
      refreshPermissionsSession,
      logout,
      can,
      canAny,
      canAll,
    }),
    [
      session,
      user,
      isInitializing,
      login,
      completeFirstLoginPassword,
      updateOwnProfile,
      changeOwnPassword,
      refreshPermissionsSession,
      logout,
      can,
      canAny,
      canAll,
    ],
  )

  if (sessionError) return <p role="alert">{sessionError} <button onClick={() => window.location.reload()}>Thử lại</button></p>
  return <StaffAuthContext.Provider value={value}>{children}</StaffAuthContext.Provider>
}
