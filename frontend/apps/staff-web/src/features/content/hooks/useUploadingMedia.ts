import { useIsMutating } from '@tanstack/react-query'
import { mediaUploadKey } from '../api/mediaApi'

export function useUploadingMedia() {
  return useIsMutating({ mutationKey: mediaUploadKey }) > 0
}
