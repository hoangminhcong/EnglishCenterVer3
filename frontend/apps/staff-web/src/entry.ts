import { CLIENT_APP_URL } from './services/api/apiConfig'

if (location.pathname === '/demo-sync') {
  void import('./services/mock/portalSync')
} else if (/^\/client(?:\/|$)/.test(location.pathname)) {
  location.replace(CLIENT_APP_URL + (location.pathname.slice(7) || '/') + location.search + location.hash)
} else {
  void import('./main')
}
