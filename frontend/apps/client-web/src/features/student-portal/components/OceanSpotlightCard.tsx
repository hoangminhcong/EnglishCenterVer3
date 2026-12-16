import type { HTMLAttributes, PointerEvent } from 'react'

function positionSpotlight({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) {
  const { left, top } = currentTarget.getBoundingClientRect()
  currentTarget.style.setProperty('--sc-spotlight-x', `${clientX - left}px`)
  currentTarget.style.setProperty('--sc-spotlight-y', `${clientY - top}px`)
}

export function OceanSpotlightCard({
  as: Card = 'article',
  className,
  tone,
  beam = false,
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: 'article' | 'div' | 'section'
  className: string
  tone?: 'slate' | 'sky' | 'emerald' | 'rose' | 'amber' | 'teal' | 'indigo'
  beam?: boolean
}) {
  return (
    <Card
      {...props}
      className={`sc-card sc-spotlight ${className}`}
      data-tone={tone}
      data-beam={beam || undefined}
      onPointerEnter={positionSpotlight}
      onPointerMove={positionSpotlight}
    />
  )
}
