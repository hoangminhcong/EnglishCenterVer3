import { useCurrentTime } from '@/shared/time/useCurrentTime'
import { useResource, rows, text, keyOf } from '@/services/api/workflow'
import { CalendarDays, Clock3, MapPin } from 'lucide-react'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { feedback, table } from '@/shared/workflow'
import { teacherPath } from '../api/teacherWorkflow'
export function TeacherDashboardPage() {
  const { todayYmdVn, nowIso } = useCurrentTime()
  const dashboard = useResource(teacherPath + 'dashboard', { today: todayYmdVn })
  const { user } = useStaffAuth()
  const sessions = rows(dashboard.data, 'todaySessions')
  return (
    <section className="wf">
      <h1>Xin chào, {user?.fullName}</h1>
      {feedback(dashboard)}
      <section className="today-agenda">
        <div className="wf-section-head">
          <h2>Lịch giảng dạy hôm nay</h2>
          <span className="agenda-date">
            <CalendarDays size={15} />
            {new Intl.DateTimeFormat('vi-VN', {
              dateStyle: 'long',
              timeZone: 'Asia/Ho_Chi_Minh',
            }).format(new Date(nowIso))}
          </span>
        </div>
        {sessions.map((r) => (
          <article key={keyOf(r, 'sessionId')}>
            <strong>
              <Clock3 size={16} />
              {text(r, 'time', 'startTime', 'schedule')}
            </strong>
            <div>
              <b>{text(r, 'classCode', 'code')}</b>
              <p>
                Buổi {text(r, 'sessionNumber')} · {text(r, 'topic')}
              </p>
            </div>
            <span>
              <MapPin size={15} />
              {text(r, 'room')}
            </span>
          </article>
        ))}
        {!sessions.length && !dashboard.isLoading && (
          <p className="wf-empty">Hôm nay bạn không có ca dạy.</p>
        )}
      </section>
      <h2>Danh sách lớp đang giảng dạy</h2>
      {table(
        ['Mã lớp', 'Khóa học', 'Lịch học', 'Phòng học', 'Sĩ số'],
        rows(dashboard.data, 'activeClasses').map((r) => ({
          key: keyOf(r, 'classId'),
          cells: [
            text(r, 'code', 'classCode'),
            text(r, 'courseName', 'name'),
            text(r, 'schedule'),
            text(r, 'room'),
            text(r, 'occupancy', 'studentCount'),
          ],
        })),
      )}
    </section>
  )
}
