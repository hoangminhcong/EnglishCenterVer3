import { Outlet } from 'react-router-dom'
import Header from '@/layouts/components/Header'
import Footer from '@/layouts/components/Footer'
import ScrollToTop from '@/layouts/components/ScrollToTop'
import { ConsultationAccess } from '@/features/consultation/consultationAccess'
import { useStudentCourseAccess } from '@/features/student-portal/hooks/useStudentPortal'

export default function PublicLayout() {
  const { canRequestConsultation } = useStudentCourseAccess()
  return (
    <ConsultationAccess.Provider value={canRequestConsultation}>
      <div className="flex min-h-screen flex-col">
        <ScrollToTop />
        <Header />
        <div className="flex-1">
          <Outlet />
        </div>
        <Footer />
      </div>
    </ConsultationAccess.Provider>
  )
}
