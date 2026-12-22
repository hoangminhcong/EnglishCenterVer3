import { Printer, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { funds, money, type Fund } from './accountingApi'

export type PeriodProps = { month: string; current: string; picker: ReactNode }

export function Kpis({ cards }: { cards: [LucideIcon, string, number, string][] }) {
  return <div className="finance-cards">
    {cards.map(([Icon, title, value, detail]) => (
      <article key={title}>
        <span><Icon size={17} aria-hidden />{title}</span>
        <strong className={value < 0 ? 'text-rose-700' : ''}>{money(value)}</strong>
        <small>{detail}</small>
      </article>
    ))}
  </div>
}

export function Fields({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="finance-fields">{rows.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  ))}</dl>
}

export function PrintActions({ close }: { close: () => void }) {
  return <div className="wf-actions">
    <button type="button" onClick={close}>Đóng</button>
    <button type="button" className="primary" onClick={() => window.print()}>
      <Printer size={16} aria-hidden /> In / Lưu PDF
    </button>
  </div>
}

export function FundField({ initial }: { initial?: Fund | null }) {
  return <label className="wf-field">Hình thức
    <select required name="method" defaultValue={initial ?? ''}>
      <option value="" disabled>Chọn hình thức</option>
      {Object.entries(funds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  </label>
}
