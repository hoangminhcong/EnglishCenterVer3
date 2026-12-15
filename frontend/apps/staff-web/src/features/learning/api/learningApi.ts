import { isValidSlug, slugifyVi } from '@english-center/utils'
import { StaffApiClientError } from '@/services/api/httpClient'
import { mockDelay, readMockCollection, writeMockCollection } from '@/services/mock/mockStorage'
import { createUniqueId } from '@/shared/utils/staffFormatters'
import type {
  ManagedMaterialRecord,
} from '@/features/learning/types/learning.types'

export const MATERIALS_MOCK_KEY = 'ec_staff_mock_materials_v6'
function buildStaffToneWavDataUrl(freqHz = 440): string {
  const sampleRate = 8000
  const numSamples = 12000 // 1.5s
  const buffer = new ArrayBuffer(44 + numSamples)
  const view = new DataView(buffer)
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + numSamples, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  writeStr(36, 'data')
  view.setUint32(40, numSamples, true)
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate
    const env = Math.min(1, (numSamples - i) / 1600)
    view.setUint8(44 + i, 128 + Math.round(55 * env * Math.sin(2 * Math.PI * freqHz * t)))
  }
  let bin = ''
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < bytes.byteLength; i += 1) bin += String.fromCharCode(bytes[i]!)
  return `data:audio/wav;base64,${btoa(bin)}`
}

const MATERIAL_DEMO_AUDIO = buildStaffToneWavDataUrl(494)

function buildSeedMaterials(): ManagedMaterialRecord[] {
  return [
    {
      id: 'mat-001',
      code: 'DOC-LR-600VOCAB',
      slug: 'so-tay-600-tu-vung-thuong-mai-toeic',
      title: 'Sổ tay 600 Từ vựng Thương mại TOEIC theo 12 chủ đề trọng tâm',
      description: 'Tài liệu tổng hợp từ vựng kèm phiên âm, ví dụ ngữ cảnh thực tế trong Part 5 & Part 7.',
      publicCategory: 'listening-reading',
      format: 'PDF',
      accessScope: 'public_web',
      targetRefLabel: 'Công khai trên Website (Tài liệu L&R)',
      media: {
        id: 'med-mat-001',
        kind: 'document',
        fileName: '600-essential-toeic-words-2026.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 4_850_000,
        url: 'https://drive.google.com/drive/folders/english-center-600-vocab',
        status: 'ready',
      },
      status: 'published',
      updatedAt: '2026-11-12T08:30:00.000Z',
    },
    {
      id: 'mat-002',
      code: 'DOC-REV-T11',
      slug: 'review-chi-tiet-xu-huong-de-thi-toeic-quy-4-2026',
      title: 'Tổng hợp & Phân tích bẫy từ vựng đề thi TOEIC thực tế Quý 4/2026',
      description: 'Bản tổng hợp các cụm collocations và cấu trúc ngữ pháp xuất hiện nhiều nhất.',
      publicCategory: 'exam-review',
      format: 'PDF',
      accessScope: 'public_web',
      targetRefLabel: 'Công khai trên Website (Review đề thi)',
      media: {
        id: 'med-mat-002',
        kind: 'document',
        fileName: 'toeic-exam-review-q4-2026.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 3_120_000,
        url: 'https://drive.google.com/drive/folders/english-center-review-q4',
        status: 'ready',
      },
      status: 'published',
      updatedAt: '2026-11-18T10:00:00.000Z',
    },
    {
      id: 'mat-003',
      code: 'DOC-SUB-700',
      slug: 'bo-chuyen-de-part-7-triple-passages-submarine',
      title: 'Chuyên đề giải nhanh 30 bộ Đoạn ba (Triple Passages) – Khóa Submarine 700+',
      description: 'Tài liệu lưu hành nội bộ dành riêng cho học viên khóa Submarine TOEIC 700+.',
      publicCategory: 'internal-only',
      format: 'PDF',
      accessScope: 'by_course',
      courseId: 'submarine-toeic',
      targetRefLabel: 'Khóa SUBMARINE TOEIC 700+',
      media: {
        id: 'med-mat-003',
        kind: 'document',
        fileName: 'submarine-part7-triple-passages.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 6_400_000,
        url: 'https://drive.google.com/drive/folders/english-center-submarine-p7',
        status: 'ready',
      },
      status: 'published',
      updatedAt: '2026-11-20T14:00:00.000Z',
    },
    {
      id: 'mat-004',
      code: 'AUD-ECS01-DICT',
      slug: 'audio-luyen-nghe-chep-chinh-ta-lop-ec-s01',
      title: 'Bộ Audio luyện nghe chép chính tả tốc độ 1.15x – Lớp EC-S01',
      description: 'Học liệu đính kèm dành riêng cho học viên lớp EC-S01 của Cô Lan Hương.',
      publicCategory: 'internal-only',
      format: 'Audio',
      accessScope: 'by_class',
      classId: 'cls-ec-s01',
      targetRefLabel: 'Lớp EC-S01 (Submarine 700+)',
      media: {
        id: 'med-mat-004',
        kind: 'audio',
        fileName: 'ec-s01-dictation-pack.mp3',
        mimeType: 'audio/mpeg',
        sizeBytes: 12_500_000,
        durationSec: 420,
        url: MATERIAL_DEMO_AUDIO,
        status: 'ready',
      },
      status: 'published',
      updatedAt: '2026-11-22T16:00:00.000Z',
    },
  ]
}

export const learningApi = {
  async listMaterials(): Promise<ManagedMaterialRecord[]> {
    await mockDelay(100)
    return readMockCollection(MATERIALS_MOCK_KEY, buildSeedMaterials)
  },

  async upsertMaterial(
    input: Omit<ManagedMaterialRecord, 'id' | 'updatedAt'> & { id?: string },
  ): Promise<ManagedMaterialRecord> {
    const normalizedCode = input.code.trim().toUpperCase()
    const normalizedSlug = slugifyVi(input.slug || input.code)

    if (!normalizedCode || !input.title.trim() || !normalizedSlug || !isValidSlug(normalizedSlug)) {
      throw new StaffApiClientError('Vui lòng nhập đầy đủ Mã học liệu, Tiêu đề và Slug hợp lệ.', 400)
    }

    if (input.accessScope === 'by_course' && !input.courseId?.trim()) {
      throw new StaffApiClientError('Vui lòng chọn Khóa học áp dụng cho học liệu.', 400)
    }
    if (input.accessScope === 'by_class' && !input.classId?.trim()) {
      throw new StaffApiClientError('Vui lòng chọn Lớp đào tạo áp dụng cho học liệu.', 400)
    }

    if (input.status === 'published') {
      if (!input.media || !input.media.url.trim() || input.media.status === 'failed') {
        throw new StaffApiClientError(
          'Học liệu bắt buộc đính kèm tệp media hợp lệ trước khi Xuất bản.',
          400,
        )
      }
    }

    const sanitizedPayload = {
      ...input,
      code: normalizedCode,
      slug: normalizedSlug,
      title: input.title.trim(),
    }


    await mockDelay()
    const current = readMockCollection(MATERIALS_MOCK_KEY, buildSeedMaterials)
    if (
      current.some((m) => m.id !== input.id && m.code.trim().toUpperCase() === normalizedCode)
    ) {
      throw new StaffApiClientError(`Mã học liệu "${normalizedCode}" đã tồn tại.`, 409)
    }
    if (
      current.some((m) => m.id !== input.id && m.slug.trim().toLowerCase() === normalizedSlug)
    ) {
      throw new StaffApiClientError(`Đường dẫn Slug học liệu "${normalizedSlug}" đã tồn tại.`, 409)
    }

    const nowIso = new Date().toISOString()

    if (input.id) {
      const idx = current.findIndex((m) => m.id === input.id)
      if (idx === -1) throw new StaffApiClientError('Không tìm thấy tài liệu.', 404)
      const updated: ManagedMaterialRecord = {
        ...current[idx]!,
        ...sanitizedPayload,
        id: input.id,
        updatedAt: nowIso,
      }
      const next = [...current]
      next[idx] = updated
      writeMockCollection(MATERIALS_MOCK_KEY, next)
      return updated
    }

    const created: ManagedMaterialRecord = {
      ...sanitizedPayload,
      id: createUniqueId('mat'),
      updatedAt: nowIso,
    }
    const next = [created, ...current]
    writeMockCollection(MATERIALS_MOCK_KEY, next)
    return created
  },
}
