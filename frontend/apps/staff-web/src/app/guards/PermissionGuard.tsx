import { useState } from 'react'
import { Navigate, Outlet, useLocation, useMatches } from 'react-router-dom'
import { ForbiddenPage } from '@/components/StaffSystemPages'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import {
  isPermittedStaffRoute,
  resolveStaffDefaultHomePath,
  staffAccessKey,
} from '@/services/permissions/permissions.config'

export function PermissionGuard() {
  const { session } = useStaffAuth()
  const { pathname, search, hash } = useLocation()
  const matches = useMatches()
  const handle = matches.at(-1)?.handle
  const system = handle === 'system' || handle === 'no-access'
  const path = pathname + search + hash
  const access = session ? staffAccessKey(session) : ''
  const permitted = isPermittedStaffRoute(session, path)
  const [previous, setPrevious] = useState({ access, path: permitted ? path : undefined })
  const changed = previous.access !== access
  const home = resolveStaffDefaultHomePath(session)
  const back = !changed ? previous.path : undefined
  const redirect = (!permitted && changed && !system) || (handle === 'no-access' && home !== '/no-access')
  if (redirect) return <Navigate to={home} replace />
  if (changed || (permitted && path !== previous.path)) {
    setPrevious({ access, path: permitted ? path : undefined })
  }
  if (!system && !permitted) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F5FAFE] px-4 py-10">
        <ForbiddenPage backTo={back} />
      </main>
    )
  }
  // Drop page-local forms and cached layout state on account or scope changes.
  return <Outlet key={access} />
}
