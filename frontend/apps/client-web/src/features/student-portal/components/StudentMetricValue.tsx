import { useEffect, useState } from 'react'

const reducedMotion = '(prefers-reduced-motion: reduce)'
const duration = 800

export function StudentMetricValue({ value }: { value: string }) {
  const [progress, setProgress] = useState(() =>
    typeof window === 'undefined' || window.matchMedia?.(reducedMotion)?.matches ? 1 : 0,
  )
  const numeric = /\d/.test(value)

  useEffect(() => {
    if (!numeric) return

    const preference = window.matchMedia?.(reducedMotion)
    const start = performance.now()
    let frame = requestAnimationFrame(tick)

    function tick(now: number) {
      const fraction = preference?.matches ? 1 : Math.max(0, Math.min(1, (now - start) / duration))
      setProgress(1 - (1 - fraction) ** 3)
      if (fraction < 1) frame = requestAnimationFrame(tick)
    }

    return () => cancelAnimationFrame(frame)
  }, [numeric])

  if (!numeric) return <strong className="sc-metric-value">{value}</strong>

  const display = progress === 1
    ? value
    : value.replace(/\d+/g, (digits) => String(Math.round(Number(digits) * progress)))

  return (
    <strong className="sc-metric-value">
      <span className="sc-metric-target">{value}</span>
      <span aria-hidden="true">{display}</span>
    </strong>
  )
}
