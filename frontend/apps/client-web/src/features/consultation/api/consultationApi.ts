import { publicApiClient } from '@/services/api/httpClient'
import { authSessionStore, clientRequest } from '@/features/auth/services/authService'
import type { CreateConsultationRequest } from '@/features/consultation/types'

interface ConsultationApiResponse {
  leadId: string
  message: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function asUuidOrNull(value?: string): string | null {
  return value && UUID_RE.test(value) ? value : null
}

export const consultationApi = {
  async submit(payload: CreateConsultationRequest): Promise<ConsultationApiResponse> {
    const body = {
      fullName: payload.fullName.trim(),
      phone: payload.phone.replace(/\s+/g, ''),
      email: payload.email?.trim() || '',
      facebookUrl: payload.facebook?.trim() || '',
      schoolOrWork: payload.school?.trim() || '',
      purpose: payload.purpose?.trim() || '',
      currentLevel: payload.currentLevel?.trim() || '',
      targetScoreText: payload.targetGoal?.trim() || '',
      interestedCourseId: asUuidOrNull(payload.courseId),
      interestedCourseLabel: payload.courseName?.trim() || '',
      preferredBranchId: asUuidOrNull(payload.branchId),
      preferredContactTime: payload.preferredTime?.trim() || '',
      note: payload.note?.trim() || '',
    }
    const path = '/public/consultations'
    return authSessionStore.getCurrentUser()
      ? clientRequest<ConsultationApiResponse>('POST', path, body)
      : publicApiClient.post<ConsultationApiResponse>(path, body)
  },
}
