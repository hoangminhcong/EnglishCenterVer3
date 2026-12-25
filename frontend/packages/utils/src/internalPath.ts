function hasControlChars(text: string) {
  return Array.from(text).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
}

// Only router paths are valid here, never an absolute or protocol-relative URL.
export function internalPath(candidate: unknown, fallback = ''): string {
  if (typeof candidate !== 'string') return fallback
  const value = candidate.trim()
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\') ||
      value.includes('://') || hasControlChars(value)) return fallback
  const path = value.split(/[?#]/, 1)[0]!
  try {
    if (path.includes('//') || /%(?:2f|5c|25|3f|23)/i.test(path) ||
        /(?:^|\/)\.{1,2}(?:\/|$)/.test(decodeURIComponent(path)) || hasControlChars(decodeURIComponent(path))) return fallback
  } catch { return fallback }
  return value
}

export function loginReturnPath(state: unknown, search: string): string {
  const params = new URLSearchParams(search)
  const redirect = state as { from?: unknown; returnUrl?: unknown } | null
  const from = redirect?.from ?? redirect?.returnUrl ?? params.get('from') ?? params.get('returnUrl')
  if (from && typeof from === 'object') {
    const { pathname, search, hash } = from as Record<string, unknown>
    if (typeof pathname !== 'string') return ''
    return internalPath(pathname + (typeof search === 'string' ? search : '') + (typeof hash === 'string' ? hash : ''))
  }
  return internalPath(from)
}
