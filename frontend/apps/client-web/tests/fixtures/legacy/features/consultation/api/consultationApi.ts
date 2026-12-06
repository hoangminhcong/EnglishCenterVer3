import { mockDelay } from '../../../services/api/mockUtils.ts'
import type { CreateConsultationRequest } from '@/features/consultation/types'

const SUCCESS_MESSAGE = 'Đăng ký thành công! English Center sẽ liên hệ tư vấn cho bạn trong thời gian sớm nhất.'

export const consultationApi = {
  /** Khách gửi đăng ký tư vấn (Form cuối trang hoặc Modal Lịch khai giảng). Backend lưu để bộ phận Sale xử lý. */
  async submit(_payload: CreateConsultationRequest): Promise<{ message: string }> {

    await mockDelay(350)
    return { message: SUCCESS_MESSAGE }
  },
}
