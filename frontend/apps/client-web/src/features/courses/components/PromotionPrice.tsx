import { useQuery } from '@tanstack/react-query'
import type { CoursePromotionPrice } from '@english-center/contracts'
import { publicApiClient } from '@/services/api/httpClient'

const money = (v: number) => v.toLocaleString('vi-VN') + ' đ'

export default function PromotionPrice({courseId, classId, hero}: {courseId?: string; classId?: string; hero?: boolean}) {
  const {data} = useQuery({
    queryKey: ['public', 'course-prices'],
    queryFn: () => publicApiClient.get<CoursePromotionPrice[]>('/public/course-prices'),
    staleTime: 30000, refetchInterval: 60000, retry: false,
  })
  const offer = data?.find(row => classId ? row.classId === classId : !row.classId && row.courseId === courseId)
  if (!offer) return null
  const q = offer.quote
  return (
    <div title={q.promotionName ?? undefined} className={hero
      ? 'mx-auto mt-5 flex w-fit max-w-full flex-wrap items-center justify-center gap-3 rounded-2xl bg-emerald-50 px-4 py-2 shadow-sm ring-1 ring-emerald-200'
      : 'mt-2 flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 ring-1 ring-emerald-200'}>
      {q.discountAmount > 0 && <del className="text-xs font-medium text-slate-600">{money(q.originalPrice)}</del>}
      <strong className={classId ? 'text-sm text-emerald-700' : 'text-lg font-extrabold text-emerald-700'}>{money(q.finalPrice)}</strong>
      {(q.giftNote || q.badge) && <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">
        {q.giftNote || q.badge}
      </span>}
    </div>
  )
}
