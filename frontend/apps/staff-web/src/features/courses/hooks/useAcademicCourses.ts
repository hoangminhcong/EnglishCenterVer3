import { useQuery } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { academicCoursesKey, coursesApi, type CourseContext } from '../api/coursesApi'

export function useAcademicCourses(context: CourseContext, enabled = true) {
  const { session } = useStaffAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: academicCoursesKey(userId, context),
    queryFn: () => coursesApi.listCourses({ context }),
    enabled: enabled && !!userId,
  })
}
