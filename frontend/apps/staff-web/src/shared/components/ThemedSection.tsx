import type { ReactNode } from 'react'
import '@/styles/section-themes.css'

type SectionTheme = 'green' | 'indigo' | 'teal' | 'rose' | 'amber' | 'ocean' | 'violet' | 'copper'

export function ThemedSection({
  as: Element = 'div',
  theme,
  className,
  children,
}: {
  as?: 'div' | 'section'
  theme: SectionTheme
  className?: string
  children: ReactNode
}) {
  return <Element className={className} data-section-theme={theme}>{children}</Element>
}
