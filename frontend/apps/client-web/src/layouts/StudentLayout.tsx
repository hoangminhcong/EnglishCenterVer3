import { ArrowLeft, BookOpenCheck, ChevronDown, House, Sprout, Trophy } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { CSSProperties } from 'react'
import UserAccountDropdown from '@/features/auth/components/UserAccountDropdown'
import { PortalToastProvider } from '@/features/student-portal/components/PortalToast'
import { usePageTitle } from '@/hooks/usePageTitle'
import '@/features/student-portal/course.css'

const navigation = [
  { path: 'dashboard', label: 'Trang chủ', icon: House },
  { path: 'assignments', label: 'Bài tập & Điểm danh', icon: BookOpenCheck },
  { path: 'exam-results', label: 'Bảng điểm & Học vụ', icon: Trophy },
  { path: 'vocabulary', label: 'Học từ vựng', icon: Sprout },
]

export default function StudentLayout({ demo = false }: { demo?: boolean }) {
  const location = useLocation()
  const base = demo ? '/demo/student' : '/student'
  const section = location.pathname.slice(base.length + 1).split('/')[0]
  const activeIndex = navigation.findIndex(({ path }) => path === section)
  usePageTitle('Khóa học của tôi')
  return (
    <PortalToastProvider>
      <div className="student-course ec-reading-font">
        <header className="sc-header">
          <div className="sc-shell">
            <div className="sc-mast">
              <Link className="sc-brand" to={base + '/dashboard'}>
                <strong>
                  <i>E</i>NGLISH CENTER
                </strong>
                <small>Chỉ cần cố gắng - Học là đỗ</small>
              </Link>
              <Link className="sc-back" to="/">
                <ArrowLeft size={15} />
                Trang chủ Website
              </Link>
              <div className="sc-account">
                {demo ? (
                  <details>
                    <summary>
                      <b>Đ</b>
                      <span>Đỗ Minh Quân</span>
                      <ChevronDown size={15} />
                    </summary>
                    <div>
                      <span>Học viên · EC-S01</span>
                      <Link to="/login">Đăng nhập tài khoản</Link>
                    </div>
                  </details>
                ) : (
                  <UserAccountDropdown />
                )}
              </div>
            </div>
            <nav aria-label="Điều hướng học viên" className="sc-nav" data-selected={activeIndex >= 0}
              style={{ '--selection-index': activeIndex } as CSSProperties}>
              {navigation.map(({ path, label, icon: Icon }) => (
                <NavLink key={path} viewTransition to={path === 'vocabulary' ? '/student/vocabulary' : base + '/' + path}>
                  <Icon size={17} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </header>
        <main className="sc-shell sc-main" key={location.pathname}>
          <Outlet />
        </main>
      </div>
    </PortalToastProvider>
  )
}
