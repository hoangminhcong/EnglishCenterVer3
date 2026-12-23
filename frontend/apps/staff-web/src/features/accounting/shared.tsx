import { Download, Printer } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { AdminKpiCard, AnimatedNumber } from '@/components/ui/AdminMotionKit'
import type { DashboardKpiAccent } from '@/features/dashboard/types/dashboard.types'
import { exportPdf } from './financePdf'
import { funds, type Fund } from './accountingApi'

export type PeriodProps = { month: string; current: string; picker: ReactNode }

type Kpi = {
  label: string
  value: number
  accentColor: DashboardKpiAccent
  count?: boolean
  to?: string
}

export function Kpis({ cards }: { cards: Kpi[] }) {
  const { search, hash, key } = useLocation()
  // React Router giữ bộ lọc khi chuyển đến phần chi tiết trên cùng trang.
  useEffect(() => {
    if (hash.startsWith('#finance-')) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash, key])

  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
    {cards.map(({ label, value, accentColor, count, to = '#finance-details' }) => (
      <AdminKpiCard key={label} label={label} accentColor={accentColor}
        to={to.startsWith('#') ? search + to : to}
        valueNode={<span className={value < 0 ? 'text-rose-700' : undefined}>
          <AnimatedNumber value={value} formatCurrency={!count} />
        </span>} />
    ))}
  </div>
}

export function Fields({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="finance-fields">{rows.map(([label, value]) => (
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  ))}</dl>
}

export function PdfActions({ filename, build, disabled, printable }: {
  filename: string
  build: () => Parameters<typeof exportPdf>[0]
  disabled?: boolean
  printable?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function run(print = false) {
    setBusy(true)
    setError(false)
    try { await exportPdf(build(), filename, print) }
    catch { setError(true) }
    finally { setBusy(false) }
  }
  return <>
    {error && <span role="alert">Không thể xuất PDF. Vui lòng thử lại.</span>}
    {printable && <button type="button" disabled={busy} onClick={() => void run(true)}>
      <Printer size={16} aria-hidden /> In
    </button>}
    <button type="button" className="primary staff-action-shine" disabled={disabled || busy}
      onClick={() => void run()}>
      <Download size={16} aria-hidden /> {busy ? 'Đang tạo PDF…' : 'Xuất PDF'}
    </button>
  </>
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
