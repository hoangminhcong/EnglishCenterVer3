import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { revenuePdf } from './financePdf'
import { AdminChartCard } from '@/components/ui/AdminMotionKit'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { PageHeader } from '@/shared/components/PageHeader'
import { feedback, select, table } from '@/shared/workflow'
import { accountingApi, dateLabel, money, useAccounting } from './accountingApi'
import { Kpis, PdfActions, type PeriodProps } from './shared'

export function OverviewPage({ month, picker }: PeriodProps) {
  const query = useAccounting('overview', month, accountingApi.overview)
  const [branch, setBranch] = useState('')
  const navigate = useNavigate()
  const { can } = useStaffAuth()
  const pendingPath = '/accounting/payments?status=PENDING&month=' + month + '&branch=' + branch
  const all = query.data?.branches ?? []
  const rows = all.filter(r => !branch || r.branchId === branch)
  const total = (key: 'income' | 'receipts' | 'pending' | 'pendingCount' | 'salaries' | 'expenses' | 'refunds' | 'profit') =>
    rows.reduce((sum, row) => sum + row[key], 0)
  const income = total('income')
  const products = new Map<string, number>()
  for (const p of query.data?.products ?? []) {
    if (!branch || p.branchId === branch) products.set(p.product, p.income + (products.get(p.product) ?? 0))
  }
  const shares = [...products].sort((a, b) => b[1] - a[1])
  const headers = ['Cơ sở', 'Lượt thu', 'Thực thu', 'Chờ duyệt', 'Hoàn tiền', 'Lương đã chi', 'Vận hành', 'Lợi nhuận']
  const report = rows.map(r => [r.name, r.receipts, r.income, r.pending, r.refunds, r.salaries, r.expenses, r.profit])
  return <>
    <PageHeader title="Tổng quan doanh thu"
      actions={<PdfActions filename={'Doanh-thu-' + month} disabled={!query.data}
        build={() => revenuePdf(dateLabel(month), branch ? rows[0]?.name ?? '' : 'Tất cả cơ sở', headers, report,
          ['Tổng cộng', total('receipts'), income, total('pending'), total('refunds'), total('salaries'),
            total('expenses'), total('profit')], shares)} />} />
    <div className="wf-bar staff-filter-panel">{picker}
      {select('Cơ sở', branch, setBranch, all.flatMap(r => r.branchId ? [[r.branchId, r.name] as [string, string]] : []), 'Tất cả cơ sở')}
      {can('finance.payments.view') && <button onClick={() => navigate(pendingPath)}>
        {total('pendingCount')} phiếu chờ duyệt
      </button>}
    </div>
    {feedback(query)}
    {query.data && <>
      <Kpis cards={[
        { label: 'Thực thu học phí', value: income, accentColor: 'sky', to: '#finance-products' },
        { label: 'Chờ đối soát', value: total('pending'), accentColor: 'amber',
          to: can('finance.payments.view') ? pendingPath : undefined },
        { label: 'Lương và vận hành', value: total('salaries') + total('expenses'), accentColor: 'indigo' },
        { label: 'Lợi nhuận tạm tính', value: total('profit'), accentColor: 'emerald' },
      ]} />
      <h2 id="finance-details">Thu chi theo cơ sở · {dateLabel(month)}</h2>
      {table(headers, report.map((r, i) => ({ key: String(i), cells: r.map((v, j) => j > 1 ? money(Number(v)) : v) })))}
      <AdminChartCard className="finance-chart space-y-4">
        <h2 id="finance-products">Tỷ trọng doanh thu theo khóa học và combo</h2>
        {!shares.length && <p>Chưa có phiếu thu đã duyệt trong kỳ.</p>}
        {shares.map(([name, amount]) => (
          <div key={name}>
            <div className="flex flex-wrap justify-between gap-2"><strong>{name}</strong>
              <span>{money(amount)} · {(100 * amount / income).toFixed(1)}%</span>
            </div>
            <progress aria-label={name} className="mt-2 block h-2 w-full" max={income} value={amount} />
          </div>
        ))}
      </AdminChartCard>
    </>}
  </>
}
