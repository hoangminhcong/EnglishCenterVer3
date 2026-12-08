import type { PointerEvent, ReactNode } from 'react'

function positionSpotlight({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) {
  const { left, top } = currentTarget.getBoundingClientRect()
  currentTarget.style.setProperty('--sc-spotlight-x', `${clientX - left}px`)
  currentTarget.style.setProperty('--sc-spotlight-y', `${clientY - top}px`)
}

export function OceanSpotlightCard({
  as: Card = 'article',
  className,
  tone,
  showPulse = false,
  children,
}: {
  as?: 'article' | 'div' | 'section'
  className: string
  tone?: 'slate' | 'sky' | 'emerald' | 'rose' | 'amber' | 'teal' | 'indigo'
  showPulse?: boolean
  children: ReactNode
}) {
  return (
    <Card
      className={`sc-card sc-spotlight ${className}`}
      data-tone={tone}
      data-pulse={showPulse || undefined}
      onPointerEnter={positionSpotlight}
      onPointerMove={positionSpotlight}
    >
      {children}
    </Card>
  )
}
