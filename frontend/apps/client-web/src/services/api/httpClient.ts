import { ApiClientError, createApiClient } from '@english-center/api-client'

export { ApiClientError }

export const publicApiClient = createApiClient({
  baseUrl: import.meta.env?.VITE_API_BASE_URL || '/api/v1',
  credentials: 'omit',
})
