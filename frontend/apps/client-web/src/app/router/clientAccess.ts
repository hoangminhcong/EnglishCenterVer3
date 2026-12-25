import { matchPath } from 'react-router-dom'
import { internalPath } from '@english-center/utils'

export function studentHome(hasEnrollment: boolean) {
  return hasEnrollment ? '/student/dashboard' : '/test-online'
}

const coursePages = [
  '/student', '/student/dashboard', '/student/my-courses', '/student/my-courses/:enrollmentId',
  '/student/learning-plan', '/student/assignments', '/student/exam-results', '/student/vocabulary/*',
  '/student/schedule', '/student/tuition', '/student/profile',
]
const otherPages = [
  '/', '/courses', '/courses/:slug', '/schedule', '/hoc-vien', '/hoc-vien/:slug', '/contact',
  '/about/branches', '/about/news', '/about/news/:id', '/change-password',
  '/test-online', '/test-online/:slug', '/test-history', '/student/history',
]
const attempts = [
  '/test-online/attempt/:attemptId', '/test-online/result/:attemptId',
  '/test-history/:attemptId', '/student/history/:attemptId',
]

export function clientReturnTarget(candidate: unknown) {
  const path = internalPath(candidate)
  if (!path) return null
  const pathname = decodeURIComponent(path.split(/[?#]/)[0]!)
  const attemptId = attempts.map(pattern => matchPath(pattern, pathname)?.params.attemptId).find(Boolean)
  const course = coursePages.some(pattern => matchPath(pattern, pathname))
  if (!attemptId && !course && !otherPages.some(pattern => matchPath(pattern, pathname))) return null
  return { path, course, attemptId }
}
