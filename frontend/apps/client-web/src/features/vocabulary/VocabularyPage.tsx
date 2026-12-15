import { lazy, Suspense, useMemo } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { NoEnrollmentCard } from '@/features/student-portal/components/NoEnrollmentCard'
import { PortalLoadingBlock } from '@/features/student-portal/components/PortalLoadingBlock'
import { useStudentPortalData } from '@/features/student-portal/hooks/useStudentPortal'
import { usePageTitle } from '@/hooks/usePageTitle'
import { GardenContext } from './gardenContext'
import { createGardenRepository } from './gardenRepository'

const Library = lazy(() => import('./Library'))
const loading = <PortalLoadingBlock label="Đang mở Vườn Từ…" />

export default function VocabularyPage() {
  usePageTitle('Học từ vựng | English Center')
  const { user, isStudent } = useAuth()
  const portal = useStudentPortalData(isStudent)
  const id = user?.id
  const garden = useMemo(() => id ? createGardenRepository(id) : null, [id])
  if (portal.isPending) return loading
  if (portal.isError) return <section className="sc-card" role="alert">
    <p>Chưa kiểm tra được thông tin ghi danh.</p>
    <button className="sc-button" onClick={() => void portal.refetch()}>Thử lại</button>
  </section>
  if (!isStudent || !user || !garden || !portal.data.hasEnrollment || portal.data.student.id !== id)
    return <NoEnrollmentCard studentName={user?.fullName || 'bạn'} />
  return (
    <GardenContext.Provider value={garden} key={id}>
      <Suspense fallback={loading}>
        <div className="word-garden"><Library account={user} /></div>
      </Suspense>
    </GardenContext.Provider>
  )
}
