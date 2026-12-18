import { ApiClientError, publicApiClient } from '@/services/api/httpClient'
import type { CourseDetails } from '@english-center/contracts'
import type { Course, CourseStatus } from '@/features/courses/types'

interface CourseApiRecord {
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
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
  isFeatured: boolean
  displayOrder: number
  details?: CourseDetails
  version: number
}

function mapCourse(row: CourseApiRecord): Course {
  const target =
    row.targetScoreLabel || (row.passingScore ? `${row.passingScore}+ TOEIC` : '')
  const thumbnail = row.thumbnailUrl || ''
  const status = row.status.toLowerCase() as CourseStatus
  return {
    ...row.details,
    id: row.id,
    slug: row.slug,
    code: row.code,
    name: row.name,
    scheduleTitle: row.scheduleTitle || row.name,
    scheduleSubtitle: row.scheduleSubtitle || '',
    targetScore: target,
    target,
    shortDescription: row.shortDescription || '',
    description: row.description || '',
    highlights: row.highlights ?? [],
    thumbnail,
    image: thumbnail,
    tuitionFee: row.listedTuitionVnd,
    duration: row.durationLabel,
    sessionsCount: row.sessionsCount,
    level: row.levelLabel,
    status,
    isFeatured: row.isFeatured,
    displayOrder: row.displayOrder,
    createdAt: '',
    updatedAt: '',
  }
}

export const courseApi = {
  async getPublicCourses(params?: { featured?: boolean }): Promise<Course[]> {
    const rows = await publicApiClient.get<CourseApiRecord[]>('/public/courses', {
      featured: params?.featured,
    })
    return rows.map(mapCourse)
  },

  /** Trả về null khi không tồn tại / đã ẩn (HTTP 404) để trang hiển thị "Không tìm thấy" */
  async getPublicCourseBySlug(slug: string): Promise<Course | null> {
    try {
      const row = await publicApiClient.get<CourseApiRecord>(
        `/public/courses/${encodeURIComponent(slug)}`,
      )
      return mapCourse(row)
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 404) return null
      throw error
    }
  },
}
