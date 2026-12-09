import { useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { localDate } from '../api/teacherWorkflow'

function positionPicker(trigger: HTMLButtonElement, panel: HTMLDivElement) {
  const edge = 8
  const { left, top, bottom } = trigger.getBoundingClientRect()
  const { clientWidth, clientHeight } = document.documentElement
  const { offsetWidth, offsetHeight } = panel
  const maxTop = clientHeight - offsetHeight - edge
  const below = bottom + edge
  panel.style.left = `${Math.max(edge, Math.min(left, clientWidth - offsetWidth - edge))}px`
  panel.style.top = `${Math.max(edge, below <= maxTop ? below : Math.min(top - offsetHeight - edge, maxTop))}px`
  panel.dataset.positioned = 'true'
}

export function TeacherMonthPicker({ value, onChange }: {
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [browseYear, setBrowseYear] = useState<number | null>(null)
  const [year, month] = value.split('-').map(Number)
  const shownYear = browseYear ?? year

  useEffect(() => {
    function reposition() {
      if (trigger.current && panel.current?.matches(':popover-open')) {
        positionPicker(trigger.current, panel.current)
      }
    }
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [])

  function pick(next: string) {
    onChange(next)
    panel.current?.hidePopover()
    trigger.current?.focus()
  }

  return (
    <div className="wf-field">
      <span>Tháng</span>
      <button
        ref={trigger}
        type="button"
        className="teacher-month-trigger"
        popoverTarget={id}
        aria-haspopup="dialog"
        aria-label={`Chọn tháng, tháng ${month} năm ${year}`}
      >
        <span>Tháng {month}/{year}</span>
        <CalendarDays size={16} aria-hidden="true" />
      </button>
      <div
        ref={panel}
        id={id}
        className="teacher-month-picker"
        popover="auto"
        role="dialog"
        aria-label="Chọn tháng và năm"
        onToggle={(event) => {
          if (event.newState === 'open') {
            if (trigger.current) positionPicker(trigger.current, event.currentTarget)
            event.currentTarget.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus()
          } else {
            delete event.currentTarget.dataset.positioned
            setBrowseYear(null)
          }
        }}
      >
        <div className="teacher-month-year">
          <button
            type="button"
            aria-label="Năm trước"
            disabled={shownYear <= 1}
            onClick={() => setBrowseYear(shownYear - 1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span aria-live="polite">{shownYear}</span>
          <button
            type="button"
            aria-label="Năm sau"
            disabled={shownYear >= 9999}
            onClick={() => setBrowseYear(shownYear + 1)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="teacher-month-grid">
          {Array.from({ length: 12 }, (_, index) => {
            const monthNumber = index + 1
            return (
              <button
                key={monthNumber}
                type="button"
                aria-label={`Tháng ${monthNumber} năm ${shownYear}`}
                aria-pressed={shownYear === year && monthNumber === month}
                onClick={() => pick(`${String(shownYear).padStart(4, '0')}-${String(monthNumber).padStart(2, '0')}`)}
              >
                Thg {monthNumber}
              </button>
            )
          })}
        </div>
        <button type="button" className="teacher-month-current" onClick={() => pick(localDate().slice(0, 7))}>
          Tháng này
        </button>
      </div>
    </div>
  )
}
