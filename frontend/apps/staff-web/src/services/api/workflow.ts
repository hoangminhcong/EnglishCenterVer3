import { authService } from '@/features/auth/services/authService'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { runWorkflow } from '@/services/mock/roleWorkflows/store.mjs'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export type Row = Record<string, unknown>
export const object = (v: unknown): Row =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : {}
export function rows(v: unknown, key = 'items'): Row[] {
  const list = Array.isArray(v) ? v : object(v)[key]
  return Array.isArray(list) ? list.map(object) : []
}
export function text(row: Row, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key]
    if (typeof v === 'string' || typeof v === 'number') return String(v)
    if (v && typeof v === 'object') {
      const nested = object(v)
      const name = nested.name ?? nested.fullName ?? nested.label ?? nested.code
      if (typeof name === 'string') return name
    }
  }
  return ''
}
export function keyOf(r: Row, specific: string) {
  return text(r, specific, 'id')
}
export const routeId = (value: string) => encodeURIComponent(value)
export const asMoney = (v: unknown) =>
  v == null || v === '' ? '—' : Number(v).toLocaleString('vi-VN') + ' ₫'
export function useSave() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: async () => {
      await cache.invalidateQueries()
    },
  })
}

async function perform<T>(method: string, path: string, params?: Record<string, unknown>, body?: unknown, token?: string): Promise<T> {
  const session = await authService.getCurrentSession()
  if (!session) throw new Error('Vui lòng đăng nhập để tiếp tục.')
  return await runWorkflow(session, method, path, params, body, token) as T
}

export const localWorkflow = {
  get: <T = unknown>(path: string, params?: Record<string, unknown>) => perform<T>('GET', path, params),
  post: <T = unknown>(path: string, body?: unknown, headers?: Record<string, string>) =>
    perform<T>('POST', path, undefined, body, headers?.['Idempotency-Key']),
  put: <T = unknown>(path: string, body: unknown) => perform<T>('PUT', path, undefined, body),
  patch: <T = unknown>(path: string, body: unknown) => perform<T>('PATCH', path, undefined, body),
}
export function useResource(path: string, params: Record<string, unknown> = {}, enabled = true) {
  const { session } = useStaffAuth()
  return useQuery({
    queryKey: ['workflow', session?.user.id, path, params],
    queryFn: () => localWorkflow.get(path, params),
    enabled: enabled && !!session,
  })
}
