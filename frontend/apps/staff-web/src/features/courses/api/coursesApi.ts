import type { CourseDetails } from '@english-center/contracts'
import { staffRequest } from '@/features/auth/services/authService'

export type CourseStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
export type CourseContext = 'CLASS_CREATE' | 'CURRICULUM'
export type CourseRecord = {
  id: string
  code: string
  slug: string
  name: string
  scheduleTitle: string
  scheduleSubtitle: string
  targetScoreLabel: string
  minEntryScore: number | null
  passingScore: number | null
  levelLabel: string
  durationLabel: string
  sessionsCount: number
  listedTuitionVnd: number
  shortDescription: string
  description: string
  highlights: string[]
  thumbnailUrl: string
  details?: CourseDetails
  status: CourseStatus
  isFeatured: boolean
  displayOrder: number
  version: number
}

export type CourseComboRecord = {
  id: string
  code: string
  name: string
  courseIds: string[]
  firstCourseId: string
  priceVnd: number
  status: CourseStatus
  version: number
}

type UpsertCourse = Omit<CourseRecord, 'id' | 'version'> & { id?: string; version?: number }
type UpsertCombo = Omit<CourseComboRecord, 'id' | 'firstCourseId' | 'version' | 'code'> &
  { id?: string; version?: number; code?: string }

const courses = '/staff/courses'
const combos = '/staff/course-combos'

function save<T>(path: string, id: string | undefined, body: unknown) {
  return id
    ? staffRequest<T>('PUT', path + '/' + encodeURIComponent(id), body)
    : staffRequest<T>('POST', path, body)
}

export const academicCoursesKey = (userId: string | undefined, context: CourseContext) =>
  ['staff', 'courses', 'academic', userId, context] as const

export const coursesApi = {
  listCourses(filters: { context?: CourseContext; status?: CourseStatus } = {}) {
    const query = new URLSearchParams()
    if (filters.context) query.set('context', filters.context)
    if (filters.status) query.set('status', filters.status)
    return staffRequest<CourseRecord[]>('GET', courses + (query.size ? '?' + query : ''))
  },
  upsertCourse({ id, ...body }: UpsertCourse) {
    return save<CourseRecord>(courses, id, body)
  },
  listCombos: () => staffRequest<CourseComboRecord[]>('GET', combos),
  upsertCombo({ id, code, name, courseIds, status, priceVnd, version }: UpsertCombo) {
    return save<CourseComboRecord>(combos, id, { code, name, courseIds, status, priceVnd, version })
  },
}
