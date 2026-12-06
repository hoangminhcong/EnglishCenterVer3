import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  ClipboardCheck,
  GraduationCap,
  MapPin,
  Target,
  Trophy,
  Users,
} from 'lucide-react'
import { LoadingBlock, ErrorBlock } from '@/components/ui/StateViews'
import { NoEnrollmentCard } from '../components/NoEnrollmentCard'
import { useCourseView } from '../model/courseView'

const detailIcons = [BookOpen, Users, GraduationCap, MapPin, CalendarDays, CalendarDays]
const metricIcons = [Target, ClipboardCheck, ChartNoAxesColumnIncreasing, Trophy]

export function StudentDashboardPage() {
  const { view, loading, error, retry, studentName } = useCourseView()
  if (loading) return <LoadingBlock label="Đang tải khóa học..." />
  if (error)
    return <ErrorBlock message="Chưa tải được khóa học của bạn." onRetry={() => void retry()} />
  if (!view) return <NoEnrollmentCard studentName={studentName} />
  return (
    <div className="sc-stack">
      <section className="sc-card sc-hero">
        <div className="sc-title-row">
          <h1>Chào {view.studentName}</h1>
          {view.status && <span className="sc-badge good">{view.status}</span>}
        </div>
        <p className="sc-goal">{view.goal}</p>
        <dl className="sc-details">
          {view.courseDetails.map(([name, value], i) => {
            const Icon = detailIcons[i]
            return (
              <div key={name}>
                <dt>
                  <Icon size={15} />
                  {name}
                </dt>
                <dd>{value}</dd>
              </div>
            )
          })}
        </dl>
      </section>
      <section className="sc-metrics" aria-label="Tiến độ học tập">
        {view.dashboard.map(([label, value, note], i) => {
          const Icon = metricIcons[i]
          const [part, total] = value.split('/').map(Number)
          return (
            <article className="sc-card sc-metric" key={label}>
              <div className="sc-metric-label">
                <span>{label}</span>
                <Icon size={17} />
              </div>
              <strong>{value}</strong>
              <p>{note}</p>
              {i < 2 && <progress aria-label={label} value={part} max={total || 1} />}
            </article>
          )
        })}
      </section>
    </div>
  )
}
