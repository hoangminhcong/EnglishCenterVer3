import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatVnd } from '@english-center/utils'
import type { DashboardKpiAccent, DashboardPeriod } from '@/features/dashboard/types/dashboard.types'
import { tabs } from '@/shared/workflow'
import './AdminMotionKit.css'

const reducedMotion = '(prefers-reduced-motion: reduce)'
const periods = [
  { value: '3m', label: '3 tháng gần nhất' },
  { value: '6m', label: '6 tháng gần nhất' },
] as const

export function AnimatedNumber({
  value,
  suffix = '',
  formatCurrency = false,
}: {
  value: number
  suffix?: string
  formatCurrency?: boolean
}) {
  const [display, setDisplay] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(reducedMotion).matches ? value : 0,
  )
  const current = useRef(display)

  useEffect(() => {
    const from = current.current
    if (value === from) return

    const motionPreference = window.matchMedia(reducedMotion)
    const start = performance.now()
    let frame = requestAnimationFrame(tick)

    function tick(now: number) {
      const progress = motionPreference.matches ? 1 : Math.min((now - start) / 800, 1)
      const eased = 1 - (1 - progress) ** 3
      current.current = Math.round(from + (value - from) * eased)
      setDisplay(current.current)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }

    return () => cancelAnimationFrame(frame)
  }, [value])

  const format = (amount: number) => (formatCurrency ? formatVnd(amount) : `${amount}${suffix}`)
  const formattedTarget = format(value)
  const formattedDisplay = format(display)
  const characters = Math.max(formattedTarget.length, formattedDisplay.length)
  return (
    <span className="admin-kpi-number" style={{ '--kpi-characters': characters } as CSSProperties}>
      <span className="sr-only">{formattedTarget}</span>
      <span aria-hidden="true">{formattedDisplay}</span>
    </span>
  )
}

function moveSpotlight({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) {
  const { left, top } = currentTarget.getBoundingClientRect()
  currentTarget.style.setProperty('--kpi-x', `${clientX - left}px`)
  currentTarget.style.setProperty('--kpi-y', `${clientY - top}px`)
}

export function AdminKpiCard({
  label,
  valueNode,
  accentColor = 'sky',
  to,
}: {
  label: string
  valueNode: ReactNode
  accentColor?: DashboardKpiAccent
  to?: string
}) {
  const className = 'admin-kpi-card group flex min-w-0 flex-col justify-between rounded-2xl border p-5 text-left shadow-xs'
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs leading-snug font-bold tracking-wide text-slate-500 uppercase">
          {label}
        </span>
        {to && (
          <span className="admin-kpi-arrow flex size-7 shrink-0 items-center justify-center rounded-lg transition-[background-color,color,translate] motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5">
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="admin-kpi-value mt-4 font-extrabold tracking-tight tabular-nums">
        {valueNode}
      </p>
    </>
  )

  return to ? (
    <Link
      to={to}
      className={className}
      data-accent={accentColor}
      onPointerEnter={moveSpotlight}
      onPointerMove={moveSpotlight}
    >
      {content}
    </Link>
  ) : <div className={className} data-accent={accentColor}>{content}</div>
}

export function AdminChartCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:border-sky-200 hover:shadow-md ${className}`}>
      {children}
    </div>
  )
}

export function PeriodSegmentedControl({
  value,
  onChange,
}: {
  value: DashboardPeriod
  onChange: (value: DashboardPeriod) => void
}) {
  return tabs(periods.map(({ value, label }) => [value, label] as const), value, onChange, 'Kỳ thống kê')
}
