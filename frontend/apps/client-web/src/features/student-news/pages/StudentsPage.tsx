import { useQuery } from '@tanstack/react-query'
import PageBanner from '@/components/ui/PageBanner'
import { ErrorBlock, LoadingBlock } from '@/components/ui/StateViews'
import NewsSidebar from '@/features/about/components/NewsSidebar'
import { useNews } from '@/features/about/hooks/useAboutData'
import { getPublishedAchievements } from '@/features/student-news/achievements'
import AchievementCard from '@/features/student-news/components/AchievementCard'
import styles from './StudentsPage.module.css'

const referenceCertificates = [
  { displayStudentName: 'Nguyen Thi Thanh Huyen', totalScore: 930 },
  { displayStudentName: 'Tran Hoang Bao', totalScore: 940 },
  { displayStudentName: 'Học viên ẩn danh', totalScore: 875 },
  { displayStudentName: 'Bui Ha Thu', totalScore: 800 },
  { displayStudentName: 'Do Hong Anh', totalScore: 735 },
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
    <div className="ec-font bg-[#F5FAFE] pb-14">
      <PageBanner title="Vinh danh học viên" />
      <div className={`${styles.content} mx-auto grid max-w-7xl grid-cols-1 items-start gap-8 px-4 pt-10 sm:px-6 lg:px-8 ${
        news.loading || posts.length ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]' : ''
      }`}>
        <main id="bang-thanh-tich" className="scroll-mt-24 space-y-6">
          {achievements.isPending && <LoadingBlock label="Đang tải thành tích…" />}
          {achievements.isError && (
            <ErrorBlock message="Chưa tải được bảng thành tích." onRetry={() => void achievements.refetch()} />
          )}
          <ul className="flex flex-col gap-6" aria-label="Bảng thành tích">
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
        </main>
        <NewsSidebar posts={posts} />
      </div>
    </div>
  )
}
