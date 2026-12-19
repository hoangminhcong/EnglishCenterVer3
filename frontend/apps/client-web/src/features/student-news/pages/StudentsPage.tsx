import { useQuery } from '@tanstack/react-query'
import PageBanner from '@/components/ui/PageBanner'
import { ErrorBlock, LoadingBlock } from '@/components/ui/StateViews'
import NewsSidebar from '@/features/about/components/NewsSidebar'
import { useNews } from '@/features/about/hooks/useAboutData'
import { getPublishedAchievements } from '@/features/student-news/achievements'
import AchievementCard from '@/features/student-news/components/AchievementCard'
import styles from './StudentsPage.module.css'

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
          {achievements.isSuccess && !results.length && <p>Chưa có thành tích được công bố.</p>}
          <ul className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
            {results.map(item => (
              <AchievementCard key={item.id} item={item} />
            ))}
          </ul>
        </section>
        <NewsSidebar posts={posts} />
      </div>
    </div>
  )
}
