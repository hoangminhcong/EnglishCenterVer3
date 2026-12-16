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
