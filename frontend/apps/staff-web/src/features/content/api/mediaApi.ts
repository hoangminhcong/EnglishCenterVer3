import { ApiClientError } from '@english-center/api-client'
import { staffRequest } from '@/features/auth/services/authService'
import type { MediaRef } from '@/shared/types/media.types'

export type MediaCategory = 'NEWS' | 'COURSE' | 'ACHIEVEMENT' | 'TEST_IMAGE' | 'TEST_AUDIO' | 'GENERAL'
type MediaAsset = {
  id: string
  originalFilename: string
  mimeType: string
  fileSizeBytes: number
  publicUrl: string
  category: MediaCategory
  createdAt: string
}

export const mediaUploadKey = ['staff', 'media', 'upload'] as const

export async function uploadMedia(file: File, category: MediaCategory): Promise<MediaRef> {
  const audio = file.type.startsWith('audio/')
  const limit = audio ? 25 : 5
  if (!file.size || file.size > limit * 1024 * 1024) throw new Error(`Chọn tệp không rỗng, tối đa ${limit} MiB.`)
  const body = new FormData()
  body.set('category', category)
  body.set('file', file)
  let asset: MediaAsset
  try {
    asset = await staffRequest<MediaAsset>('POST', '/staff/media/upload', body)
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 503) {
      throw new Error('Không kết nối được kho tệp. Vui lòng kiểm tra cấu hình Supabase Storage.', { cause: error })
    }
    throw error
  }
  return {
    id: asset.id, kind: asset.mimeType.startsWith('audio/') ? 'audio' : 'image', fileName: asset.originalFilename,
    mimeType: asset.mimeType, sizeBytes: asset.fileSizeBytes, url: asset.publicUrl, status: 'ready',
  }
}
