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
import type { CSSProperties } from 'react'
import { ErrorBlock } from '@/components/ui/StateViews'
import { NoEnrollmentCard } from '../components/NoEnrollmentCard'
import { OceanSpotlightCard } from '../components/OceanSpotlightCard'
import { PortalLoadingBlock } from '../components/PortalLoadingBlock'
import { StudentMetricValue } from '../components/StudentMetricValue'
import { useCourseView } from '../model/courseView'
import { STUDENT_LEARNING_STATUS_LABELS } from '../model/studentPortal.types'

const detailIcons = [BookOpen, Users, GraduationCap, MapPin, CalendarDays, CalendarDays]
const metrics = [
  { icon: Target, tone: 'sky' },
  { icon: ClipboardCheck, tone: 'emerald' },
  { icon: ChartNoAxesColumnIncreasing, tone: 'teal' },
  { icon: Trophy, tone: 'indigo' },
] as const

export function StudentDashboardPage() {
  const { view, loading, error, retry, studentName } = useCourseView()
  if (loading) return <PortalLoadingBlock label="Đang tải khóa học..." />
  if (error)
    return <ErrorBlock message="Chưa tải được khóa học của bạn." onRetry={() => void retry()} />
  if (!view) return <NoEnrollmentCard studentName={studentName} />
  const studying = view.status === STUDENT_LEARNING_STATUS_LABELS.studying
  return (
    <div className="sc-stack">
      <OceanSpotlightCard as="section" className="sc-hero" tone="sky" beam>
        <div className="sc-title-row">
          <h1>Chào {view.studentName}</h1>
          {view.status && (
            <span className={studying ? 'sc-badge sc-enrollment' : 'sc-badge'}>
              {studying && <span className="ec-pulse-dot" aria-hidden="true" />}
              {view.status}
            </span>
          )}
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
                <dd className={i === 0 ? 'sc-course-name' : undefined}>{value}</dd>
              </div>
            )
          })}
        </dl>
      </OceanSpotlightCard>
      <section className="sc-metrics" aria-label="Tiến độ học tập">
        {view.dashboard.map(([label, value, note], i) => {
          const { icon: Icon, tone } = metrics[i]
          const [part, total] = value.split('/').map(Number)
          const progress = i < 2 && Number.isFinite(part) && Number.isFinite(total) && total > 0
            ? Math.max(0, Math.min(part, total))
            : null
          return (
            <OceanSpotlightCard className="sc-metric" tone={tone} key={label}>
              <div className="sc-metric-label">
                <span>{label}</span>
                <span className="sc-metric-icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
              </div>
              <StudentMetricValue key={value} value={value} />
              <p>{note}</p>
              {progress !== null && (
                <div
                  className="sc-metric-progress"
                  role="progressbar"
                  aria-label={label}
                  aria-valuemin={0}
                  aria-valuenow={progress}
                  aria-valuemax={total}
                  style={{ '--sc-progress-width': `${(progress / total) * 100}%` } as CSSProperties}
                />
              )}
            </OceanSpotlightCard>
          )
        })}
      </section>
    </div>
  )
}
