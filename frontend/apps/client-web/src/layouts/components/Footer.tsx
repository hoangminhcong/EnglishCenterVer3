import { useCanRequestConsultation } from '@/features/consultation/consultationAccess'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { navItems } from '@/config/center-info'
import { useCenterInfo } from '@/hooks/useCenterInfo'
import ConsultationSection from '@/features/consultation/components/ConsultationSection'
import FloatingContact from '@/layouts/components/FloatingContact'
import BackToTop from '@/layouts/components/BackToTop'
import FooterAbout from '@/layouts/components/FooterAbout'
import FooterContact from '@/layouts/components/FooterContact'
import FooterSocial from '@/layouts/components/FooterSocial'
import './Footer.css'

const quickLinks = navItems.flatMap(({ children, label, to }) => children ?? (to ? [{ label, to }] : []))

export default function Footer() {
  const canRequestConsultation = useCanRequestConsultation()
  const { data: centerInfo, error } = useCenterInfo()
  return (
    <>
      {canRequestConsultation && <ConsultationSection />}

      <footer className="ec-footer ec-font text-sm">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 md:pl-16 md:pr-24 min-[1440px]:px-8">
          <div className="grid gap-9 py-9 sm:grid-cols-[.8fr_1.2fr] lg:grid-cols-[1.45fr_.66fr_1.05fr] lg:gap-8 lg:py-12 xl:gap-14">
            <FooterAbout name={centerInfo?.name} slogan={centerInfo?.slogan} />
            <nav aria-labelledby="footer-explore">
              <h2 id="footer-explore" className="ec-footer-heading">Khám phá</h2>
              <ul className="grid grid-cols-2 gap-x-3 max-[360px]:text-xs sm:grid-cols-1">
                {quickLinks.map(({ label, to }) => (
                  <li key={to}>
                    <Link to={to} className="group inline-flex min-h-11 items-center gap-2 rounded-sm font-semibold transition-colors hover:text-slate-950">
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-sky-900 transition group-hover:text-orange-700 motion-safe:group-hover:translate-x-1" />
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <section aria-labelledby="footer-contact" className="min-w-0">
              <h2 id="footer-contact" className="ec-footer-heading">Thông tin liên hệ</h2>
              {centerInfo ? <FooterContact info={centerInfo} /> : (
                <p role={error ? 'alert' : 'status'}>{error?.message ?? 'Đang tải thông tin trung tâm…'}</p>
              )}
            </section>
          </div>
          {centerInfo && (
            <div className="flex flex-col-reverse items-center justify-between gap-4 border-t border-sky-900/20 py-5 md:flex-row">
              <p className="mx-10 text-center text-xs font-medium leading-relaxed md:mx-0 md:text-left">{centerInfo.copyrightText}</p>
              <FooterSocial social={centerInfo.social} />
            </div>
          )}
        </div>
      </footer>

      <FloatingContact />
      <BackToTop />
    </>
  )
}
