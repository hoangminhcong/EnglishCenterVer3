import { useQuery } from '@tanstack/react-query'
import { getPublishedAchievements } from '@/features/student-news/achievements'
import PageBanner from '@/components/ui/PageBanner'

export default function StudentsPage() {
  const achievements = useQuery({
    queryKey: ['public', 'achievements'],
    queryFn: getPublishedAchievements,
    staleTime: 0,
  })
  return (
    <>
      <PageBanner title="HỌC VIÊN" />
      <section className="mx-auto max-w-7xl px-4 py-8">
        <h2 className="text-xl font-bold">Vinh danh học viên</h2>
        {achievements.isFetching ? <p role="status">Đang tải thành tích…</p>
          : achievements.isError ? <p role="alert">{achievements.error.message} <button onClick={() => void achievements.refetch()}>Thử lại</button></p>
          : achievements.data?.length ? (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {achievements.data.map((item) => (
                <li key={item.id} className="rounded-lg border p-4">
                  {item.certificateImageUrl && <img src={item.certificateImageUrl} alt={item.displayStudentName} className="mb-3 max-h-56 rounded-lg object-contain" />}
                  <h3 className="font-bold">{item.displayStudentName}</h3>
                  <p>{item.examYear} · TOEIC {item.totalScore}</p>
                  {item.shareQuote && <p>{item.shareQuote}</p>}
                </li>
              ))}
            </ul>
          ) : <p>Chưa có thành tích được công bố.</p>}
      </section>
    </>
  )
}
