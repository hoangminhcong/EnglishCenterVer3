const host = globalThis.location?.hostname || 'localhost'
export const CLIENT_APP_URL = import.meta.env?.VITE_CLIENT_APP_URL || 'http://' + host + ':5173'
export const STAFF_APP_URL = import.meta.env?.VITE_STAFF_APP_URL || 'http://' + host + ':5174'
