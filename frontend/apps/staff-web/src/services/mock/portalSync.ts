import { CLIENT_APP_URL } from '../api/apiConfig'
import { getStudentEnrollments } from './roleWorkflows/store.mjs'
import { DEMO_STUDENT_SUPERVISION_KEY, type ManagedAchievementRecord, type ManagedNewsRecord } from '@english-center/contracts'

const clientOrigin = new URL(CLIENT_APP_URL).origin
const news = 'ec_staff_mock_news_v6'
const achievements = 'ec_staff_mock_achievements_v6'
const courses = 'ec_staff_mock_courses_v6'
const tests = 'ec_demo_public_tests'
const publicKeys = [news, achievements, courses, tests, DEMO_STUDENT_SUPERVISION_KEY]

function publicValue(key: string) {
  const raw = localStorage.getItem(key)
  if (!raw) return null
  const data = JSON.parse(raw)
  if (key === news) return data.filter((r: ManagedNewsRecord) => r.status === 'published')
  if (key === achievements) return data.filter((r: ManagedAchievementRecord) => r.status === 'published' && r.publicConsentGranted !== false)
    .map((r: ManagedAchievementRecord) => {
      const names = r.studentFullName.trim().split(/\s+/)
      const name = r.anonymizeName ? names.map((part, i) => i ? part[0] + '.' : part).join(' ') : r.studentFullName
      return { id: r.id, studentFullName: name, certificateImageUrl: r.certificateImageUrl,
        examYear: r.examYear, listeningScore: r.listeningScore, readingScore: r.readingScore,
        totalScore: r.totalScore, status: 'published', shareQuote: r.shareQuote }
    })
  if (key === courses) return data.filter((r: { status: string }) => ['active', 'paused'].includes(r.status))
  if (key === DEMO_STUDENT_SUPERVISION_KEY) return data.filter((r: { status: string }) => r.status === 'suspended')
    .map((r: { id: string }) => ({ id: r.id, status: 'suspended' }))
  return data
}

function publish(keys: string[]) {
  const entries = Object.fromEntries(keys.map(key => [key, publicValue(key)]))
  parent.postMessage({ type: 'ec-published', entries }, clientOrigin)
}

if (parent !== window) {
  let studentId: string | undefined
  function publishEnrollments() {
    if (!studentId) return
    parent.postMessage({
      type: 'ec-student-enrollments', studentId, enrollments: getStudentEnrollments(studentId),
    }, clientOrigin)
  }
  window.addEventListener('message', event => {
    if (event.origin !== clientOrigin || event.source !== parent) return
    if (event.data?.type === 'ec-subscribe') publish(publicKeys)
    if (event.data?.type !== 'ec-student-directory') return
    const { students, consultations } = event.data
    if (Array.isArray(students)) {
      const identities = students.filter(r => r && typeof r.id === 'string' && typeof r.username === 'string')
        .map(({ id, username, fullName, email, phone, createdAt }) => ({ id, username, fullName, email, phone, createdAt }))
      localStorage.setItem('ec_demo_student_directory', JSON.stringify(identities))
      studentId = identities.find(account => account.id === event.data.studentId)?.id
      publishEnrollments()
    }
    if (Array.isArray(consultations)) {
      const stored: { id?: string; submittedAt?: string }[] = JSON.parse(localStorage.getItem('ec_client_sample_consultations') || '[]')
      const seen = new Set(stored.map(r => r.id || r.submittedAt))
      for (const lead of consultations) {
        if (lead && typeof lead.phone === 'string' && typeof lead.fullName === 'string' && !seen.has(lead.id || lead.submittedAt)) {
          stored.push(lead)
          seen.add(lead.id || lead.submittedAt)
        }
      }
      localStorage.setItem('ec_client_sample_consultations', JSON.stringify(stored))
    }
  })
  window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage) return
    if (!event.key || event.key === 'ec_role_workflows_v1') publishEnrollments()
    if (!event.key) publish(publicKeys)
    else if (publicKeys.includes(event.key)) publish([event.key])
  })
  parent.postMessage({ type: 'ec-sync-ready' }, clientOrigin)
}
