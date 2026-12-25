export { createPortalAuth, isWrongPortal } from './auth/portalAuth'
export type { AuthTokenProvider } from './auth/tokenProvider'
export { createSessionRefresher } from './auth/refreshSession'
export {
  createApiClient,
  type ApiClientConfig,
  type ApiClientInstance,
  type ApiEnvelope,
  type HttpMethod,
  type QueryParams,
  type RequestOptions,
} from './client/createApiClient'
export { ApiClientError } from './errors/apiError'
export { publishSessionChange, watchSession } from './auth/sessionSync'
