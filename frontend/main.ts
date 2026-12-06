const client = /^\/client(?:\/|$)/.test(location.pathname)
if (client) {
  void import('./apps/client-web/src/main')
} else {
  document.title = 'English Center Staff Portal'
  void import('./apps/staff-web/src/main')
}
