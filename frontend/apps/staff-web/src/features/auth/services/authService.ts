import { createPortalAuth, publishSessionChange } from '@english-center/api-client'
import type {
  AuthenticatedStaffSessionDto,
  ChangeOwnStaffPasswordRequestDto,
  CompleteFirstLoginPasswordRequestDto,
  StaffLoginOutcomeDto,
  StaffLoginRequestDto,
  StaffOwnProfileBundleDto,
  UpdateOwnStaffProfileRequestDto,
} from '@english-center/contracts'
import { createHttpAuthAdapter } from '../adapters/httpAuthAdapter'

export const STAFF_SESSION_KEY = 'ec_staff_auth_changed'
export const STAFF_AUTH_EXPIRED = 'ec-staff-auth-expired'
export const STAFF_AUTH_SYNC_EVENT = 'ec-staff-auth-sync'

export function notifyStaffAuthStateChanged(): void {
  publishSessionChange(STAFF_SESSION_KEY)
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(STAFF_AUTH_SYNC_EVENT))
  }
}

const portal = createPortalAuth(import.meta.env?.VITE_API_BASE_URL || '/api/v1', 'STAFF', () => {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(STAFF_AUTH_EXPIRED))
  }
})

export const staffRequest = portal.authorized
const repository = createHttpAuthAdapter(portal)

export const authService = {
  async login(input: StaffLoginRequestDto): Promise<StaffLoginOutcomeDto> {
    const outcome = await repository.login(input)
    if (outcome.outcome === 'AUTHENTICATED') publishSessionChange(STAFF_SESSION_KEY)
    return outcome
  },

  async completeFirstLoginPassword(
    input: CompleteFirstLoginPasswordRequestDto,
  ): Promise<AuthenticatedStaffSessionDto> {
    const session = await repository.completeFirstLoginPassword(input)
    publishSessionChange(STAFF_SESSION_KEY)
    return session
  },

  async getMyProfileBundle(): Promise<StaffOwnProfileBundleDto> {
    return repository.getMyProfileBundle()
  },

  async updateOwnProfile(
    input: UpdateOwnStaffProfileRequestDto,
  ): Promise<StaffOwnProfileBundleDto> {
    const updated = await repository.updateOwnProfile(input)
    publishSessionChange(STAFF_SESSION_KEY)
    return updated
  },

  async changeOwnPassword(input: ChangeOwnStaffPasswordRequestDto): Promise<void> {
    await repository.changeOwnPassword(input)
  },

  async getCurrentSession(): Promise<AuthenticatedStaffSessionDto | null> {
    return repository.getCurrentUser()
  },

  async logout(): Promise<void> {
    await repository.logout()
    publishSessionChange(STAFF_SESSION_KEY)
  },
}
