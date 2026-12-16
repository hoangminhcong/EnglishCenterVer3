import { useQuery } from '@tanstack/react-query'
import PageBanner from '@/components/ui/PageBanner'
import { ErrorBlock, LoadingBlock } from '@/components/ui/StateViews'
import NewsSidebar from '@/features/about/components/NewsSidebar'
import { useNews } from '@/features/about/hooks/useAboutData'
import { getPublishedAchievements } from '@/features/student-news/achievements'
import AchievementCard from '@/features/student-news/components/AchievementCard'
import styles from './StudentsPage.module.css'

const referenceCertificates = [
  { displayStudentName: 'Nguyen Thi Thanh Huyen', totalScore: 930, listeningScore: 495, readingScore: 435 },
  { displayStudentName: 'Tran Hoang Bao', totalScore: 940, listeningScore: 495, readingScore: 445 },
  { displayStudentName: 'Học viên ẩn danh', totalScore: 875, listeningScore: 475, readingScore: 400 },
  { displayStudentName: 'Bui Ha Thu', totalScore: 800, listeningScore: 455, readingScore: 345 },
  { displayStudentName: 'Do Hong Anh', totalScore: 735, listeningScore: 435, readingScore: 300 },
].map(item => ({ ...item, certificateImageUrl: `/images/certificates/toeic-${item.totalScore}.webp` }))

export default function StudentsPage() {
  const news = useNews()
  const achievements = useQuery({
    queryKey: ['public', 'achievements'],
    queryFn: getPublishedAchievements,
    staleTime: 0,
  })
  const results = achievements.data ?? []
  const posts = news.data?.slice(0, 5) ?? []

  return (
    <div className="ec-font bg-[#F5FAFE] pb-14 [&_h1]:text-balance">
      <PageBanner title="Vinh danh học viên" badge="Bảng vàng English Center" />
      <div className={`${styles.content} mx-auto grid max-w-[90rem] grid-cols-[minmax(0,1fr)] items-start gap-8 px-4 pt-8 sm:px-6 lg:px-8 lg:pt-10 ${
        posts.length > 0 ? '2xl:grid-cols-[minmax(0,1fr)_18rem]' : ''
      }`}>
        <section id="bang-thanh-tich" aria-label="Bảng thành tích" className="min-w-0 scroll-mt-24 space-y-6">
          {achievements.isPending && <LoadingBlock label="Đang tải thành tích…" />}
          {achievements.isError && (
            <ErrorBlock message="Chưa tải được bảng thành tích." onRetry={() => void achievements.refetch()} />
          )}
          <ul className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
            {results.filter(item => item.certificateImageUrl).map(item => (
              <AchievementCard key={item.id} item={item} />
            ))}
            {referenceCertificates.map(item => (
              <AchievementCard key={item.certificateImageUrl} item={item} reference />
            ))}
            {results.filter(item => !item.certificateImageUrl).map(item => (
              <AchievementCard key={item.id} item={item} />
            ))}
          </ul>
        </section>
        <NewsSidebar posts={posts} />
      </div>
    </div>
  )
}
