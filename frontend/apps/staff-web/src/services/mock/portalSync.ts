import { CLIENT_APP_URL } from '../api/apiConfig'

// Chỉ còn đồng bộ đề thi cho đến khi triển khai Phase 11–12.
const clientOrigin = new URL(CLIENT_APP_URL).origin
const tests = 'ec_demo_public_tests'

function publish() {
  const entries = { [tests]: JSON.parse(localStorage.getItem(tests) || 'null') }
  parent.postMessage({ type: 'ec-published', entries }, clientOrigin)
}

if (parent !== window) {
  window.addEventListener('message', event => {
    if (event.origin !== clientOrigin || event.source !== parent) return
    if (event.data?.type === 'ec-subscribe') publish()
  })
  window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (!event.key || event.key === tests)) publish()
  })
  parent.postMessage({ type: 'ec-sync-ready' }, clientOrigin)
}
