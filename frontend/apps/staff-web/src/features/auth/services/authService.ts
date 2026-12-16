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

export const STAFF_AUTH_EXPIRED = 'ec-staff-auth-expired'
export const STAFF_AUTH_SYNC_EVENT = 'ec-staff-auth-sync'

export function notifyStaffAuthStateChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(STAFF_AUTH_SYNC_EVENT))
  }
}

const repository = createHttpAuthAdapter(() => {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(STAFF_AUTH_EXPIRED))
  }
})

export const authService = {
  async login(input: StaffLoginRequestDto): Promise<StaffLoginOutcomeDto> {
    return repository.login(input)
  },

  async completeFirstLoginPassword(
    input: CompleteFirstLoginPasswordRequestDto,
  ): Promise<AuthenticatedStaffSessionDto> {
    return repository.completeFirstLoginPassword(input)
  },

  async getMyProfileBundle(): Promise<StaffOwnProfileBundleDto> {
    return repository.getMyProfileBundle()
  },

  async updateOwnProfile(
    input: UpdateOwnStaffProfileRequestDto,
  ): Promise<StaffOwnProfileBundleDto> {
    const updated = await repository.updateOwnProfile(input)
    notifyStaffAuthStateChanged()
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
  },
}
