import { useQuery } from '@tanstack/react-query'
import { ArrowDown, CalendarDays, ChevronRight, Medal } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getPublishedAchievements } from '@/features/student-news/achievements'
import CertificateGallery from '@/features/student-news/components/CertificateGallery'
import { usePageTitle } from '@/hooks/usePageTitle'
import styles from './StudentsPage.module.css'

type Achievement = ReturnType<typeof getPublishedAchievements>[number]

function AchievementCard({ item }: { item: Achievement }) {
  const skills = [
    { label: 'Listening', score: item.listeningScore },
    { label: 'Reading', score: item.readingScore },
  ].filter(skill => skill.score != null)

  return (
    <li className="flex min-w-0 flex-col rounded-2xl border border-[var(--ec-border)] bg-white p-5 shadow-[0_4px_16px_rgba(36,59,83,0.045)] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-[#fff2d7] text-[#916315]">
          <Medal size={23} strokeWidth={1.7} aria-hidden="true" />
        </span>
        <span className="flex items-center gap-1.5 text-sm font-medium text-slate-600">
          <CalendarDays size={15} aria-hidden="true" /> Năm {item.examYear}
        </span>
      </div>
      <h3 className="mt-4 text-xl leading-snug font-bold wrap-break-word">{item.displayStudentName}</h3>
      <p className="mt-2 mb-5 flex flex-wrap items-baseline gap-x-2">
        <strong className="text-[2.5rem] leading-none font-extrabold tracking-tight text-[var(--ec-accent-hover)]">{item.totalScore}</strong>
        <span className="text-sm font-medium text-slate-600">điểm TOEIC</span>
      </p>
      {skills.length > 0 && (
        <dl className="mt-auto flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--ec-border)] pt-3 text-sm">
          {skills.map(({ label, score }) => (
            <div key={label} className="flex items-baseline gap-2">
              <dt className="text-slate-600">{label}</dt>
              <dd className="font-bold tabular-nums">{score}</dd>
            </div>
          ))}
        </dl>
      )}
      {item.certificateImageUrl && (
        <img src={item.certificateImageUrl} alt={`Phiếu điểm của ${item.displayStudentName}`} loading="lazy"
          className="mt-4 aspect-[1.88] w-full rounded-lg border border-[var(--ec-border)] bg-[var(--ec-bg)] object-contain" />
      )}
    </li>
  )
}

export default function StudentsPage() {
  usePageTitle('Vinh danh học viên | English Center')
  const achievements = useQuery({
    queryKey: ['public', 'achievements'],
    queryFn: getPublishedAchievements,
    staleTime: 0,
  })
  const results = achievements.isSuccess && !achievements.isFetching ? achievements.data : []

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pt-4 pb-14 text-[var(--ec-text)] sm:px-6 sm:pt-6 lg:px-8 lg:pb-20">
      <nav aria-label="Đường dẫn" className="mb-4 flex items-center gap-2 text-sm font-medium text-slate-600">
        <Link to="/" className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">Trang chủ</Link>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">Học viên</span>
      </nav>

      <section aria-labelledby="students-title" className={styles.hero}>
        <div className="relative">
          <p className="flex items-center gap-3 text-xs font-bold tracking-widest text-sky-100 uppercase">
            <span aria-hidden="true" className="h-0.5 w-8 bg-[#f3bc64]" />
            TOEIC Listening &amp; Reading
          </p>
          <h1 id="students-title" className="mt-4 text-[clamp(2.6rem,5.4vw,4.75rem)] leading-[1.07] font-extrabold tracking-tight text-white">
            Vinh danh <span className="block text-[var(--ec-pastel)]">học viên</span>
          </h1>
          <a href="#bang-thanh-tich" className="mt-6 inline-flex min-h-11 items-center gap-3 rounded-full bg-white px-5 py-2 text-sm font-bold text-[var(--ec-text)] hover:bg-sky-100 active:bg-sky-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white lg:mt-8">
            Xem bảng thành tích <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
        <CertificateGallery />
      </section>

      <section id="bang-thanh-tich" aria-labelledby="achievements-title" className="mt-9 scroll-mt-24 sm:mt-12">
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <h2 id="achievements-title" className="text-2xl font-bold tracking-tight sm:text-[1.875rem]">Bảng thành tích</h2>
          <span aria-hidden="true" className="hidden h-px flex-1 bg-[var(--ec-border)] sm:block" />
          {results.length > 0 && <span className="text-sm font-medium text-slate-600">{results.length} kết quả</span>}
        </div>
        {results.length > 0 ? (
          <ul className={styles.results}>
            {results.map(item => <AchievementCard key={item.id} item={item} />)}
          </ul>
        ) : (
          <div className="rounded-2xl border border-[var(--ec-border)] bg-white p-6 text-center text-slate-600">
            {achievements.isPending || achievements.isFetching ? <p role="status">Đang tải thành tích…</p>
              : achievements.isError ? (
                <div role="alert">
                  <p>Chưa tải được bảng thành tích.</p>
                  <button type="button" onClick={() => void achievements.refetch()} className="mt-2 min-h-11 cursor-pointer rounded-lg px-4 font-semibold text-[var(--ec-accent-hover)] underline">Thử lại</button>
                </div>
              ) : <p>Chưa có thành tích được công bố.</p>}
          </div>
        )}
      </section>
    </main>
  )
}
