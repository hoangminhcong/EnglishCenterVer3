import { mockDelay } from '../../../services/api/mockUtils.ts'
import { courses as seedCourses } from '../mocks.ts'
import type { Course } from '@/features/courses/types'

/** Khóa học hiển thị công khai: 'active' (đang mở) và 'paused' (tạm ngừng). 'draft'/'archived' luôn bị ẩn. */
const isPubliclyVisible = (course: Course) =>
  course.status === 'active' || course.status === 'paused'

type CatalogRow = Pick<Course, 'id' | 'slug' | 'code' | 'name' | 'scheduleTitle' | 'scheduleSubtitle' | 'shortDescription' | 'description' | 'highlights' | 'sessionsCount' | 'status' | 'isFeatured' | 'displayOrder' | 'updatedAt' | 'thumbnail'> & {
  listedTuitionVnd: number
  passingScore?: number | null
  targetScoreLabel?: string
}

function catalog(): Course[] {
  const raw = typeof window !== 'undefined' ? window.localStorage.getItem('ec_staff_mock_courses_v6') : null
  if (!raw) return seedCourses
  const records: CatalogRow[] = JSON.parse(raw)
  return records.map(row => {
    const seed = seedCourses.find(course => course.id === row.id)
    const target = row.targetScoreLabel || (row.passingScore ? String(row.passingScore) + '+ TOEIC' : '')
    const isLegacyUnsplash = typeof row.thumbnail === 'string' && row.thumbnail.includes('images.unsplash.com')
    const thumbnail = (!isLegacyUnsplash && row.thumbnail) ? row.thumbnail : (seed?.thumbnail || '')
    return { ...seed, ...row, target, targetScore: target, image: thumbnail, thumbnail,
      tuitionFee: row.listedTuitionVnd, createdAt: seed?.createdAt ?? row.updatedAt }
  })
}

export const courseApi = {
  async getPublicCourses(params?: { featured?: boolean }): Promise<Course[]> {

    await mockDelay()
    return catalog()
      .filter((c) => isPubliclyVisible(c) && (params?.featured === undefined || c.isFeatured === params.featured))
      .sort((a, b) => a.displayOrder - b.displayOrder)
  },

  /** Trả về null khi không tồn tại / đã ẩn (HTTP 404) để trang hiển thị "Không tìm thấy" */
  async getPublicCourseBySlug(slug: string): Promise<Course | null> {

    await mockDelay(150)
    const found = catalog().find((c) => c.slug === slug && isPubliclyVisible(c))
    return found ?? null
  },
}
