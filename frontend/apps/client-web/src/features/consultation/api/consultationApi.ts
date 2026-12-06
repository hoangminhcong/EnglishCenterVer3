import type { CreateConsultationRequest } from '@/features/consultation/types'

export const consultationApi = {
  async submit(payload: CreateConsultationRequest): Promise<{ message: string }> {
    const key = 'ec_client_sample_consultations'
    const requests = JSON.parse(localStorage.getItem(key) || '[]')
    requests.push({ ...payload, id: crypto.randomUUID(), submittedAt: new Date().toISOString() })
    localStorage.setItem(key, JSON.stringify(requests))
    window.dispatchEvent(new Event('ec-directory-changed'))
    return { message: 'Đã lưu đăng ký tư vấn mẫu trong trình duyệt này.' }
  },
}
