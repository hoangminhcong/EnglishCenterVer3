import { watchSession } from '@english-center/api-client'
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
  staffAccessKey,
} from '@/services/permissions/permissions.config'
import { projectSessionToStaffUser } from '@/types/rbac.types'
import { StaffAuthContext } from '@/features/auth/context/staffAuthContextInstance'
import {
  STAFF_AUTH_EXPIRED,
  STAFF_AUTH_SYNC_EVENT,
  STAFF_SESSION_KEY,
  authService,
} from '@/features/auth/services/authService'

export function StaffAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthenticatedStaffSessionDto | null>(null)
  const [isInitializing, setIsInitializing] = useState<boolean>(true)

  const currentIdentity = useRef<string | undefined>(undefined)
  const revision = useRef(0)
  const [sessionError, setSessionError] = useState(false)
  const applySession = useCallback((resolved: AuthenticatedStaffSessionDto | null) => {
    revision.current++
    const identity = resolved ? staffAccessKey(resolved) : undefined
    if (currentIdentity.current !== identity) staffQueryClient.clear()
    currentIdentity.current = identity
    setSessionError(false)
    setIsInitializing(false)
    setSession(resolved)
  }, [])

  const refreshPermissionsSession = useCallback(async () => {
    const started = ++revision.current
    try {
      const resolved = await authService.getCurrentSession()
      if (started !== revision.current) return null
      applySession(resolved)
      return resolved
    } catch {
      if (started === revision.current) setSessionError(true)
      return null
    }
  }, [applySession])

  useEffect(() => {
    const cancelPending = () => { revision.current++ }
    const sync = () => { void refreshPermissionsSession() }
    const expired = () => applySession(null)
    const stop = watchSession(STAFF_SESSION_KEY, STAFF_AUTH_SYNC_EVENT, sync)
    window.addEventListener(STAFF_AUTH_EXPIRED, expired)
    sync()
    return () => {
      cancelPending()
      window.removeEventListener(STAFF_AUTH_EXPIRED, expired)
      stop()
    }
  }, [applySession, refreshPermissionsSession])

  const login = useCallback(
    async (input: StaffLoginRequestDto): Promise<StaffLoginOutcomeDto> => {
      revision.current++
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
      revision.current++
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
    revision.current++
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

  if (sessionError) return <p role="alert">Chưa xác minh được phiên đăng nhập. <button onClick={() => void refreshPermissionsSession()}>Thử lại</button></p>
  return <StaffAuthContext.Provider value={value}>{children}</StaffAuthContext.Provider>
}
