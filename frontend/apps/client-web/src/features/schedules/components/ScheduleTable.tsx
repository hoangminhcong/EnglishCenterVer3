import { useCanRequestConsultation } from '@/features/consultation/consultationAccess'
import { formatDate } from '@/utils/format'
import ScheduleStatusBadge from '@/features/schedules/components/ScheduleStatusBadge'
import type { PublicScheduleItem, ScheduleReference } from '@/features/schedules/types'

import PromotionPrice from '@/features/courses/components/PromotionPrice'

interface ScheduleTableProps {
  items: (PublicScheduleItem | ScheduleReference)[]
  startIndex: number
}

function formatStudyTime(startTime: string, endTime: string): string {
  if (!endTime) return startTime
  return `${startTime} - ${endTime}`
}

export default function ScheduleTable({ items, startIndex }: ScheduleTableProps) {
  const canRequestConsultation = useCanRequestConsultation()
  return (
    <div className="w-full overflow-hidden rounded-lg border border-[#DCEAF3] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr className="bg-[#75BDEB] text-xs font-bold uppercase tracking-wider text-white sm:text-[13px]">
              <th scope="col" className="w-14 px-3 py-3.5 text-center">
                STT
              </th>
              <th scope="col" className="px-4 py-3.5">
                Tên khóa học
              </th>
              <th scope="col" className="px-3 py-3.5 text-center">
                Lớp
              </th>
              <th scope="col" className="px-3 py-3.5 text-center">
                Ngày khai giảng
              </th>
              <th scope="col" className="px-3 py-3.5 text-center">
                Lịch học
              </th>
              <th scope="col" className="px-3 py-3.5 text-center">
                Thời gian
              </th>
              <th scope="col" className="px-3 py-3.5 text-center">
                Trạng thái
              </th>
              {canRequestConsultation && (
                <th scope="col" className="px-4 py-3.5 text-center">
                  Thao tác
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#DCEAF3] bg-white text-sm text-[#243B53]">
            {items.map((item, idx) => {
              const stt = String(startIndex + idx + 1).padStart(2, '0')
              const reference = 'timeLabel' in item
              const displayDate = reference
                ? (item.day === null ? 'Linh hoạt' : `${item.day}/${item.month}`)
                : (item.startDateDisplay ?? (item.startDate ? formatDate(item.startDate) : 'Linh hoạt'))
              const displayTime = reference ? item.timeLabel : formatStudyTime(item.startTime, item.endTime)

              return (
                <tr key={item.id} className="transition-colors hover:bg-[#EAF6FD]/60">
                  <td className="px-3 py-4 text-center text-xs font-semibold text-[#64748B]">{stt}</td>

                  <td className="px-4 py-4">
                    <div className="font-bold text-[#243B53]">{item.courseName}</div>
                    {!reference && <PromotionPrice classId={item.id}/>}
                    {item.courseSubtitle && (
                      <div className="mt-0.5 text-xs font-medium text-[#64748B]">{item.courseSubtitle}</div>
                    )}
                  </td>

                  <td className="px-3 py-4 text-center">
                    <div className="font-semibold text-[#243B53]">{item.classTypeLabel}</div>
                    <div className="mt-0.5 text-[11px] text-[#64748B]">{reference ? (item.branchId ? 'Offline' : 'Online') : item.studyMode}</div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-4 text-center font-semibold text-[#243B53]">
                    {displayDate}
                  </td>

                  <td className="px-3 py-4 text-center text-[#64748B]">{item.studyDays}</td>

                  <td className="whitespace-nowrap px-3 py-4 text-center text-[#64748B]">{displayTime}</td>

                  <td className="px-3 py-4 text-center">
                    {reference ? <span className="whitespace-nowrap text-[#64748B]">Tham khảo</span> : <ScheduleStatusBadge status={item.status} />}
                  </td>

                  {canRequestConsultation && (
                    <td className="px-4 py-4 text-center">
                      {!reference && (item.status !== 'open' && item.status !== 'upcoming' ? (
                        <button type="button" disabled className="cursor-not-allowed whitespace-nowrap rounded border border-gray-200 bg-gray-100 px-4 py-1.5 text-xs font-semibold text-gray-400">
                          Đăng ký
                        </button>
                      ) : (
                        <a href="#footer-consultation-form" className="inline-block whitespace-nowrap rounded border border-[#75BDEB] bg-white px-4 py-1.5 text-xs font-semibold text-[#2878B8] hover:bg-[#2878B8] hover:text-white">
                          Đăng ký
                        </a>
                      ))}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
