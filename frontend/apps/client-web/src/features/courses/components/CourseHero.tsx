import { useCanRequestConsultation } from '@/features/consultation/consultationAccess'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarDays, MessageSquarePlus, Target } from 'lucide-react'
import { SCHEDULE_PATH } from '@/config/center-info'
import type { Course } from '@/features/courses/types'
import PromotionPrice from './PromotionPrice'

interface CourseHeroProps {
  course: Course
  onConsultClick: () => void
}

export default function CourseHero({ course, onConsultClick }: CourseHeroProps) {
  const canRequestConsultation = useCanRequestConsultation()
  const heroBg = course.bannerImage || course.thumbnail || course.image
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showBgImage = Boolean(heroBg) && failedSrc !== heroBg
  const [, mainTitle = course.name, titleNote] = course.name.match(/^(.+?)\s+(\([^()]+\))$/) ?? []

  return (
    <section className="relative overflow-hidden bg-gradient-to-r from-[#2878B8] to-[#75BDEB] py-14 text-white sm:py-20">
      {showBgImage && (
        <img
          src={heroBg}
          alt=""
          loading="eager"
          onError={() => setFailedSrc(heroBg)}
          className="absolute inset-0 size-full object-contain opacity-[0.06] mix-blend-luminosity"
        />
      )}

      <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-24 left-10 h-60 w-60 rounded-full bg-cyan-400/15 blur-2xl" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Link
          to="/courses"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-white underline-offset-4 drop-shadow-sm hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Danh sách khóa học
        </Link>

        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-4 flex flex-wrap items-center justify-center gap-2.5">
            {course.targetScore && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-900/20 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-xs">
                <Target className="h-3.5 w-3.5" />
                Mục tiêu: {course.targetScore}
              </span>
            )}

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs ${
                course.status === 'active'
                  ? 'bg-emerald-50 font-bold text-emerald-700 shadow-xs ring-1 ring-emerald-200'
                  : 'bg-amber-50 font-bold text-amber-900 ring-1 ring-white/30'
              }`}
            >
              {course.status === 'active' && <span className="size-1.5 rounded-full bg-emerald-500" />}
              {course.status === 'active' ? 'Đang mở đăng ký' : 'Tạm ngừng nhận lớp'}
            </span>
          </div>

          <h1 className="text-3xl font-extrabold uppercase tracking-wide text-white drop-shadow-[0_2px_10px_rgba(12,74,110,0.4)] sm:text-4xl lg:text-5xl">
            {mainTitle}
            {titleNote && <>{' '}<span className="text-[#FFA65F]">{titleNote}</span></>}
          </h1>

          {course.shortDescription && (
            <p className="mx-auto mt-4 max-w-2xl text-sm font-medium leading-relaxed text-sky-50 drop-shadow-[0_1px_4px_rgba(12,74,110,0.45)] sm:text-base">
              {course.shortDescription}
            </p>
          )}

          {course.tuitionFee > 0 && <PromotionPrice courseId={course.id} hero/>}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            {canRequestConsultation && (
              <button
                type="button"
                onClick={onConsultClick}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F26522] px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-white shadow-lg shadow-orange-900/20 transition hover:-translate-y-0.5 hover:bg-[#d95314]"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Đăng ký tư vấn khóa học
              </button>
            )}

            <Link
              to={SCHEDULE_PATH}
              className="inline-flex items-center gap-2 rounded-xl border border-white/70 bg-white px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-[#0369A1] shadow-md shadow-sky-900/10 transition-colors hover:bg-sky-50"
            >
              <CalendarDays className="h-4 w-4" />
              Xem lịch khai giảng
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
