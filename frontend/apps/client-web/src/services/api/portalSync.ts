import { STAFF_APP_URL } from './apiConfig'
import { authSessionStore } from '@/features/auth/services/authService'
import {
  DEMO_STUDENT_ACCOUNTS_KEY, DEMO_STUDENT_SUPERVISION_KEY, DEMO_ENROLLMENTS_PREFIX, type DemoStudentIdentity,
} from '@english-center/contracts'

const allowed = new Set(['ec_staff_mock_news_v6', 'ec_staff_mock_achievements_v6', 'ec_staff_mock_courses_v6',
  'ec_demo_public_tests', DEMO_STUDENT_SUPERVISION_KEY])
const staffOrigin = new URL(STAFF_APP_URL).origin

export function connectStaffDemo() {
  const frame = document.createElement('iframe')
  frame.hidden = true
  frame.title = 'Đồng bộ dữ liệu mẫu'
  frame.src = staffOrigin + '/demo-sync'

  const sendDirectory = () => {
    const accounts: { user: DemoStudentIdentity }[] = JSON.parse(localStorage.getItem(DEMO_STUDENT_ACCOUNTS_KEY) || '[]')
    const students = accounts.map(({ user: { id, username, fullName, email, phone, createdAt } }) =>
      ({ id, username, fullName, email, phone, createdAt }))
    const consultations = JSON.parse(localStorage.getItem('ec_client_sample_consultations') || '[]')
    const studentId = authSessionStore.getCurrentUser()?.id
    frame.contentWindow?.postMessage({ type: 'ec-student-directory', studentId, students, consultations }, staffOrigin)
  }
  function storeUpdate(key: string, value: unknown) {
    const oldValue = localStorage.getItem(key)
    const newValue = value == null ? null : JSON.stringify(value)
    if (newValue === oldValue) return
    if (newValue == null) localStorage.removeItem(key)
    else localStorage.setItem(key, newValue)
    window.dispatchEvent(new StorageEvent('storage', { key, newValue, oldValue, storageArea: localStorage }))
  }
  function onStorage(event: StorageEvent) {
    if (event.key === DEMO_STUDENT_ACCOUNTS_KEY || event.key === 'ec_client_sample_consultations') sendDirectory()
  }
  function onMessage(event: MessageEvent) {
    if (event.origin !== staffOrigin || event.source !== frame.contentWindow) return
    if (event.data?.type === 'ec-sync-ready') {
      frame.contentWindow?.postMessage({ type: 'ec-subscribe' }, staffOrigin)
      sendDirectory()
    } else if (event.data?.type === 'ec-student-enrollments') {
      const { studentId, enrollments } = event.data
      if (studentId && studentId === authSessionStore.getCurrentUser()?.id && Array.isArray(enrollments)) {
        storeUpdate(DEMO_ENROLLMENTS_PREFIX + studentId, enrollments)
      }
    } else if (event.data?.type === 'ec-published' && event.data.entries) {
      for (const [key, value] of Object.entries(event.data.entries)) {
        if (allowed.has(key)) storeUpdate(key, value)
      }
    }
  }
  window.addEventListener('message', onMessage)
  window.addEventListener('storage', onStorage)
  window.addEventListener('ec-directory-changed', sendDirectory)
  const unsubscribe = authSessionStore.subscribe(sendDirectory)
  document.body.appendChild(frame)
  return () => {
    unsubscribe()
    frame.remove()
    window.removeEventListener('message', onMessage)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('ec-directory-changed', sendDirectory)
  }
}
