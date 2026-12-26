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
// Client công khai (không gửi cookie nhân sự), dùng để gọi các API /public/*.
const website = createApiClient({
  baseUrl: import.meta.env?.VITE_API_BASE_URL || '/api/v1',
  credentials: 'omit',
})
// Đường dẫn API backend (gọi ngầm qua HTTP, khác với URL trên thanh địa chỉ trình duyệt).
const leads = '/staff/sales/leads'
const registrations = '/staff/sales/registrations'
// Hàm tiện ích gửi GET có kèm phiên đăng nhập nhân sự và query params (?bucket=&q=&page=...).
const get = <T>(path: string, params?: QueryParams) =>
  staffRequest<T>('GET', path, undefined, { params })

// Tập hợp các hàm gọi API cho phân hệ Sales (khớp với LeadController và RegistrationController ở backend).
export const salesApi = {
  // #94 Thống kê dashboard tháng của Sale đang đăng nhập.
  dashboard: () => get<Row>('/staff/sales/dashboard'),
  // #95 Lấy danh sách khách hàng (lọc bucket MINE/WEB_UNASSIGNED, tìm kiếm q, phân trang page/pageSize).
  leads: (params: QueryParams) => get<Page>(leads, params),
  // #96 Chi tiết 1 hồ sơ khách hàng.
  lead: (id: string) => get<Row>(leads + '/' + encodeURIComponent(id)),
  // #97 Kiểm tra trùng SĐT hoặc email với hồ sơ khách hàng khác.
  duplicates: (params: QueryParams) => get<DuplicateResult>(leads + '/duplicates', params),
  // #98 Tạo mới hồ sơ khách hàng thủ công.
  createLead: (body: Row) => staffRequest<Row>('POST', leads, body),
  // #99 Cập nhật hồ sơ khách hàng (cần khớp version).
  updateLead: (id: string, body: Row) => staffRequest<Row>('PATCH', leads + '/' + encodeURIComponent(id), body),
  // #100 Nhận phụ trách khách hàng đăng ký từ website (WEB_UNASSIGNED -> MINE).
  claim: (id: string) => staffRequest<Row>('POST', leads + '/' + encodeURIComponent(id) + '/claim'),
  // #101 Lấy khóa lẻ/combo đang mở bán và các ưu đãi đủ điều kiện theo học viên.
  options: (params: QueryParams) => get<Row & { promotions?: PromotionChoice[] }>('/registration-options', params),
  // Danh sách cơ sở công khai từ website.
  branches: () => website.get<Row[]>('/public/branches'),
  // #91 Danh sách lớp học đang mở của trung tâm để Sale chọn khi ghi danh.
  classes: (params: QueryParams) => get<Row[]>('/staff/training/center-classes', params),
  // #102 Danh sách hồ sơ ghi danh ENROLLED của Sale theo tháng/năm và phân trang.
  registrations: (params: QueryParams) => get<Page>(registrations, params),
  // #103 Chi tiết 1 hồ sơ ghi danh.
  registration: (id: string) => get<Row>(registrations + '/' + encodeURIComponent(id)),
  // #104 Xem trước lớp, cam kết đầu ra và học phí sau ưu đãi trước khi chốt ghi danh.
  preview: (body: Row) => staffRequest<Row>('POST', registrations + '/preview', body),
  // #105 Tạo ghi danh mới (gửi kèm Idempotency-Key để chống tạo trùng).
  createRegistration: (body: Row, key: string) => staffRequest<Row>('POST', registrations, body, {
    headers: { 'Idempotency-Key': key },
  }),
  // #106 Cập nhật hồ sơ ghi danh khi chưa đối soát học phí.
  updateRegistration: (id: string, body: Row) =>
    staffRequest<Row>('PUT', registrations + '/' + encodeURIComponent(id), body),
  // #107 Hủy ghi danh (ENROLLED -> CANCELLED) kèm version để kiểm tra xung đột.
  cancel: (id: string, version: unknown) =>
    staffRequest<Row>('POST', registrations + '/' + encodeURIComponent(id) + '/status', {
      toStatus: 'CANCELLED', version,
    }),
}
