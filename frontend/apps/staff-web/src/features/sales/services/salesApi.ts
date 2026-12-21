import { createApiClient, type QueryParams } from '@english-center/api-client'
import { staffRequest } from '@/features/auth/services/authService'
import type { Row } from '@/services/api/workflowData'

type Page = { items: Row[]; total: number; pagination: { page: number; totalPages: number } }
type DuplicateResult = { emailMatch: boolean; phoneMatch: boolean }
export type PromotionChoice = {
  promotionId: string
  name: string
  applyMode: 'AUTO' | 'VOUCHER'
  badge: string
  giftNote?: string | null
  finalPrice: number
  minGroupSize?: number | null
  campus?: string | null
  earlyDays?: number | null
  classIds: string[]
}
const website = createApiClient({
  baseUrl: import.meta.env?.VITE_API_BASE_URL || '/api/v1',
  credentials: 'omit',
})
const leads = '/staff/sales/leads'
const registrations = '/staff/sales/registrations'
const get = <T>(path: string, params?: QueryParams) =>
  staffRequest<T>('GET', path, undefined, { params })

export const salesApi = {
  dashboard: () => get<Row>('/staff/sales/dashboard'),
  leads: (params: QueryParams) => get<Page>(leads, params),
  lead: (id: string) => get<Row>(leads + '/' + encodeURIComponent(id)),
  duplicates: (params: QueryParams) => get<DuplicateResult>(leads + '/duplicates', params),
  createLead: (body: Row) => staffRequest<Row>('POST', leads, body),
  updateLead: (id: string, body: Row) => staffRequest<Row>('PATCH', leads + '/' + encodeURIComponent(id), body),
  claim: (id: string) => staffRequest<Row>('POST', leads + '/' + encodeURIComponent(id) + '/claim'),
  options: (params: QueryParams) => get<Row & { promotions?: PromotionChoice[] }>('/registration-options', params),
  branches: () => website.get<Row[]>('/public/branches'),
  classes: (params: QueryParams) => get<Row[]>('/staff/training/center-classes', params),
  registrations: (params: QueryParams) => get<Page>(registrations, params),
  registration: (id: string) => get<Row>(registrations + '/' + encodeURIComponent(id)),
  preview: (body: Row) => staffRequest<Row>('POST', registrations + '/preview', body),
  createRegistration: (body: Row, key: string) => staffRequest<Row>('POST', registrations, body, {
    headers: { 'Idempotency-Key': key },
  }),
  updateRegistration: (id: string, body: Row) =>
    staffRequest<Row>('PUT', registrations + '/' + encodeURIComponent(id), body),
  cancel: (id: string, version: unknown) =>
    staffRequest<Row>('POST', registrations + '/' + encodeURIComponent(id) + '/status', {
      toStatus: 'CANCELLED', version,
    }),
}
