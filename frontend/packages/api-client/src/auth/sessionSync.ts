// Tabs share a change marker only. The server identifies the account from its portal cookie.
export function publishSessionChange(key: string) {
  try { localStorage.setItem(key, String(Date.now()) + '-' + Math.random()) } catch { /* focus still works */ }
}

export function watchSession(key: string, eventName: string, synchronize: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) synchronize()
  }
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) synchronize()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', synchronize)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener(eventName, synchronize)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', synchronize)
    window.removeEventListener('pageshow', onPageShow)
    window.removeEventListener(eventName, synchronize)
  }
}
