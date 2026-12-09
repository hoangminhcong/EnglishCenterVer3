import { useCurrentTime } from '@/shared/time/useCurrentTime'
import { useResource, rows, text, keyOf } from '@/services/api/workflow'
import { CalendarDays, Clock3, MapPin } from 'lucide-react'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { AdminKpiCard, AnimatedNumber } from '@/components/ui/AdminMotionKit'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { feedback, table } from '@/shared/workflow'
import { teacherPath } from '../api/teacherWorkflow'
import './TeacherPortal.css'
export function TeacherDashboardPage() {
  const { todayYmdVn, nowIso } = useCurrentTime()
  const dashboard = useResource(teacherPath + 'dashboard', { today: todayYmdVn })
  const { user, can } = useStaffAuth()
  const sessions = rows(dashboard.data, 'todaySessions')
  const classes = rows(dashboard.data, 'activeClasses')
  return (
    <ThemedSection as="section" theme="ocean" className="wf teacher-page">
      <PageHeader
        title={user?.fullName ? `Xin chào, ${user.fullName}` : 'Teacher Dashboard'}
        badge={<span className="count-badge section-count">Giảng viên</span>}
      />
      {feedback(dashboard)}
      {dashboard.isSuccess && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4">
          <AdminKpiCard
            label="Lớp đang giảng dạy"
            accentColor="sky"
            to={can('teaching-plan.view') ? '/teacher/teaching-plans' : undefined}
            valueNode={<AnimatedNumber value={classes.length} />}
          />
          <AdminKpiCard
            label="Ca dạy hôm nay"
            accentColor="emerald"
            to={can('teacher.schedule.view') ? '/teacher/schedule' : undefined}
            valueNode={<AnimatedNumber value={sessions.length} />}
          />
        </div>
      )}
      <section className="today-agenda staff-form-panel">
        <div className="wf-section-head">
          <h2>Lịch giảng dạy hôm nay</h2>
          <span className="agenda-date section-count">
            <CalendarDays size={15} aria-hidden="true" />
            {new Intl.DateTimeFormat('vi-VN', {
              dateStyle: 'long',
              timeZone: 'Asia/Ho_Chi_Minh',
            }).format(new Date(nowIso))}
          </span>
        </div>
        {sessions.map((r) => (
          <article key={keyOf(r, 'sessionId')}>
            <strong>
              <Clock3 size={16} aria-hidden="true" />
              {text(r, 'time', 'startTime', 'schedule')}
            </strong>
            <div>
              <b>{text(r, 'classCode', 'code')}</b>
              <p>
                Buổi {text(r, 'sessionNumber')} · {text(r, 'topic')}
              </p>
            </div>
            <span>
              <MapPin size={15} aria-hidden="true" />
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
        [
          { label: 'Mã lớp', tone: 'emphasis' },
          'Khóa học',
          { label: 'Lịch học', tone: 'support' },
          'Phòng học',
          { label: 'Sĩ số', tone: 'support' },
        ],
        classes.map((r) => ({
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
    </ThemedSection>
  )
}
