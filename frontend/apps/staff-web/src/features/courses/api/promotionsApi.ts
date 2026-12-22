import type { CoursePromotionPrice } from '@english-center/contracts'
import { useQuery } from '@tanstack/react-query'
import { staffRequest } from '@/features/auth/services/authService'

export type Terms = {
  name: string
  code: string | null
  description: string
  applyMode: 'AUTO' | 'VOUCHER'
  priority: number
  discountType: 'PERCENT' | 'FIXED_AMOUNT' | 'GIFT'
  discountValue: number
  maxDiscountAmount: number | null
  giftNote: string | null
  minOrderAmount: number
  targetAudience: 'ALL' | 'NEW' | 'RETURNING' | 'EARLY_BIRD' | 'GROUP'
  minGroupSize: number
  earlyDays: number
  campusId: string | null
  scope: 'ALL' | 'COURSE' | 'COMBO' | 'BOTH'
  stackable: boolean
  startAt: string
  endAt: string
  usageLimit: number | null
  perStudentLimit: number
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED'
  courseIds: string[]
  comboIds: string[]
  version?: number
}
export type Program = {
  id: string
  terms: Terms
  state: 'DRAFT' | 'UPCOMING' | 'RUNNING' | 'EXHAUSTED' | 'EXPIRED' | 'PAUSED'
  everUsed: boolean
  usedCount: number
}

export type Option = {id: string; name: string}
export type Catalog = {items: Program[]; prices: CoursePromotionPrice[]; campuses: Option[]}
type Usage = {
  id: string
  studentName: string
  classCode: string
  enrollmentCode: string
  promotionName: string
  promotionCode: string | null
  originalPrice: number
  discountAmount: number
  finalPrice: number
  giftNote: string | null
  groupSize: number
  appliedAt: string
  cancelledAt: string | null
}
const path = '/staff/promotions'
export const promotionKey = ['staff','courses','promotions'] as const
export const audiences = {
  ALL: 'Mọi học viên', NEW: 'Học viên mới', RETURNING: 'Học tiếp', EARLY_BIRD: 'Đăng ký sớm', GROUP: 'Đăng ký nhóm',
}

export function usePromotions(enabled: boolean) {
  return useQuery({ queryKey: promotionKey, queryFn: promotionsApi.catalog, enabled, refetchInterval: 60000, staleTime: 0 })
}

export const promotionsApi = {
  catalog: () => staffRequest<Catalog>('GET', path),
  save: (terms: Terms, id?: string) => id
    ? staffRequest<Program>('PUT', path + '/' + id, terms)
    : staffRequest<Program>('POST', path, terms),
  toggle: (row: Program) => staffRequest<Program>('PATCH', path + '/' + row.id + '/status', {
    status: row.terms.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE', version: row.terms.version,
  }),
  history: (id: string) => staffRequest<Usage[]>('GET', path + '/' + id + '/usages'),
}
