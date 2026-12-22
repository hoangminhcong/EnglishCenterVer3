import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react'
import { Check, Ellipsis } from 'lucide-react'
import type { StaffRole } from '@english-center/contracts'
import { staffRoles, translated, type Option } from '@/shared/workflow'
import './AccountUiKit.css'

export function OceanInput({
  label,
  id,
  type = 'text',
  required,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const fallbackId = useId()
  const inputId = id ?? fallbackId
  const [visible, setVisible] = useState(false)
  const password = type === 'password'

  return (
    <div className="ocean-input-field grid min-w-0 gap-1.5" data-password={password || undefined}>
      <label className="text-xs font-semibold text-slate-700" htmlFor={inputId}>
        {label} {required && <span className="text-sky-700" aria-hidden="true">*</span>}
      </label>
      <div className="relative">
        <input
          {...props}
          className={`ocean-input ${className}`}
          id={inputId}
          required={required}
          type={password && visible ? 'text' : type}
        />
        {password && (
          <div className="ocean-password-actions">
            <button
              type="button"
              className="ocean-password-toggle"
              aria-controls={inputId}
              aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setVisible((previous) => !previous)}
              disabled={props.disabled}
            >
              {visible ? 'Ẩn' : 'Hiện'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function AccountOptionCards({
  label,
  name,
  options,
  onChange,
  defaultValue,
  className = '',
}: {
  label: string
  name: string
  options: readonly Option[]
  onChange?: (value: string) => void
  defaultValue: string
  className?: string
}) {
  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="mb-2 text-xs font-semibold text-slate-700">
        {label} <span className="text-sky-700" aria-hidden="true">*</span>
      </legend>
      <div className={`grid grid-cols-2 gap-2 ${className}`}>
        {options.map(([value, title]) => (
          <label className="account-option-card" key={value}>
            <input type="radio" name={name} value={value} defaultChecked={value === defaultValue} onChange={() => onChange?.(value)} className="sr-only" required />
            <span>{title}</span>
            <span className="account-option-indicator" aria-hidden="true"><Check size={11} /></span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const roleStyles: Record<StaffRole, string> = {
  ADMIN: 'border-sky-200/80 bg-sky-50 text-sky-700',
  SALES: 'border-amber-200/80 bg-amber-50 text-amber-800',
  ACCOUNTANT: 'border-teal-200/80 bg-teal-50 text-teal-700',
  TEACHER: 'border-indigo-200/80 bg-indigo-50 text-indigo-700',
  ACADEMIC: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
}

export function RoleBadge({ role }: { role: StaffRole | 'STUDENT' }) {
  const color = (role === 'STUDENT' ? undefined : roleStyles[role]) ?? 'border-slate-200 bg-slate-100 text-slate-700'
  return (
    <span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${color}`}>
      {role === 'STUDENT' ? 'Học viên' : translated(role, staffRoles)}
    </span>
  )
}

interface RowAction {
  label: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}

function positionMenu(trigger: HTMLButtonElement, menu: HTMLDivElement) {
  const { top, right, bottom } = trigger.getBoundingClientRect()
  const { clientWidth, clientHeight } = document.documentElement
  const { offsetWidth, offsetHeight } = menu
  const left = Math.max(8, Math.min(right - offsetWidth, clientWidth - offsetWidth - 8))
  const below = bottom + 6
  const menuTop = below + offsetHeight <= clientHeight - 8 ? below : Math.max(8, top - offsetHeight - 6)

  menu.style.left = `${left}px`
  menu.style.top = `${menuTop}px`
}

export function RowActionGroup({
  name,
  primary,
  actions,
}: {
  name: string
  primary: RowAction
  actions: readonly RowAction[]
}) {
  const menuId = useId()
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const dismiss = () => {
      if (menu.current?.matches(':popover-open')) menu.current.hidePopover()
    }
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open])

  function run(action: RowAction) {
    if (menu.current?.matches(':popover-open')) menu.current.hidePopover()
    action.onClick()
  }

  return (
    <div className="account-row-actions inline-flex items-center gap-1.5 whitespace-nowrap">
      <button type="button" disabled={primary.disabled} onClick={() => run(primary)}>
        {primary.label}
      </button>
      <button
        ref={trigger}
        type="button"
        aria-label={`Thao tác khác cho ${name}`}
        popoverTarget={menuId}
        className="account-row-more"
        disabled={actions.every((action) => action.disabled)}
      >
        <Ellipsis size={16} aria-hidden="true" />
      </button>

      <div
        id={menuId}
        ref={menu}
        role="group"
        aria-label={`Thao tác tài khoản ${name}`}
        popover="auto"
        className="account-action-menu"
        data-positioned={open || undefined}
        onToggle={(event) => {
          const nextOpen = event.newState === 'open'
          if (nextOpen && trigger.current) positionMenu(trigger.current, event.currentTarget)
          setOpen(nextOpen)
        }}
      >
        {actions.map((action) => (
          <button
            type="button"
            key={action.label}
            data-danger={action.danger || undefined}
            disabled={action.disabled}
            onClick={() => run(action)}
          >
            {action.label}
          </button>
        ))}
      </div>
    </div>
  )
}
