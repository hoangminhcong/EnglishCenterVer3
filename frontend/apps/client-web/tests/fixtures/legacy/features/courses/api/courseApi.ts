import { mockDelay } from '../../../services/api/mockUtils.ts'
import { courses as seedCourses } from '../mocks.ts'
import type { Course } from '@/features/courses/types'

/** Khóa học hiển thị công khai: 'active' (đang mở) và 'paused' (tạm ngừng). 'draft'/'archived' luôn bị ẩn. */
const isPubliclyVisible = (course: Course) =>
  course.status === 'active' || course.status === 'paused'

export const courseApi = {
  async getPublicCourses(params?: { featured?: boolean }): Promise<Course[]> {

    await mockDelay()
    return seedCourses
      .filter((c) => isPubliclyVisible(c) && (params?.featured === undefined || c.isFeatured === params.featured))
      .sort((a, b) => a.displayOrder - b.displayOrder)
  },

  /** Trả về null khi không tồn tại / đã ẩn (HTTP 404) để trang hiển thị "Không tìm thấy" */
  async getPublicCourseBySlug(slug: string): Promise<Course | null> {

    await mockDelay(150)
    const found = seedCourses.find((c) => c.slug === slug && isPubliclyVisible(c))
    return found ?? null
  },
}
