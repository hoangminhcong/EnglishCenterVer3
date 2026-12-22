import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChartNoAxesCombined, Clock3, Download, Landmark, Wallet } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { feedback, select, table } from '@/shared/workflow'
import { accountingApi, dateLabel, money, useAccounting } from './accountingApi'
import { Kpis, type PeriodProps } from './shared'

// SpreadsheetML giữ nguyên kiểu số tiền và không diễn giải tên khóa học thành công thức.
function exportExcel(month: string, rows: (string | number)[][]) {
  const xml = rows.map(row => '<Row>' + row.map(cell => {
    const value = String(cell).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    return '<Cell><Data ss:Type="' + (typeof cell === 'number' ? 'Number' : 'String') + '">' + value + '</Data></Cell>'
  }).join('') + '</Row>').join('')
  const namespace = 'urn:schemas-microsoft-com:office:spreadsheet'
  const file = new Blob(['<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="' + namespace + '" xmlns:ss="' + namespace + '"><Worksheet ss:Name="' + month +
    '"><Table><Column ss:Width="205"/><Column ss:Width="100" ss:Span="7"/>', xml,
    '</Table></Worksheet></Workbook>'], { type: 'application/vnd.ms-excel' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'Tai-chinh-' + month + '.xml'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function OverviewPage({ month, picker }: PeriodProps) {
  const query = useAccounting('overview', month, accountingApi.overview)
  const [branch, setBranch] = useState('')
  const navigate = useNavigate()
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
    <PageHeader title="Tổng quan doanh thu" description="Thực thu và chi phí theo ngày ghi sổ."
      actions={<button className="primary staff-action-shine" disabled={!query.data}
        onClick={() => exportExcel(month, [headers, ...report, [], ['Khóa học / Combo', 'Thực thu'], ...shares])}>
        <Download size={16} aria-hidden /> Xuất Excel
      </button>} />
    <div className="wf-bar staff-filter-panel">{picker}
      {select('Cơ sở', branch, setBranch, all.flatMap(r => r.branchId ? [[r.branchId, r.name] as [string, string]] : []), 'Tất cả cơ sở')}
      <button onClick={() => navigate('/accounting/payments?status=PENDING&month=' + month + '&branch=' + branch)}>
        {total('pendingCount')} phiếu chờ duyệt
      </button>
    </div>
    {feedback(query)}
    {query.data && <>
      <Kpis cards={[
        [Landmark, 'Thực thu học phí', income, total('receipts') + ' lượt đóng đủ'],
        [Clock3, 'Chờ đối soát', total('pending'), total('pendingCount') + ' phiếu chờ duyệt'],
        [Wallet, 'Lương và vận hành', total('salaries') + total('expenses'), 'Đã chi lương ' + money(total('salaries'))],
        [ChartNoAxesCombined, 'Lợi nhuận tạm tính', total('profit'), 'Đã trừ ' + money(total('refunds')) + ' hoàn tiền'],
      ]} />
      <h2>Thu chi theo cơ sở · {dateLabel(month)}</h2>
      {table(headers, report.map((r, i) => ({ key: String(i), cells: r.map((v, j) => j > 1 ? money(Number(v)) : v) })))}
      <h2>Tỷ trọng doanh thu theo khóa học và combo</h2>
      <div className="finance-panel space-y-4">
        {!shares.length && <p>Chưa có phiếu thu đã duyệt trong kỳ.</p>}
        {shares.map(([name, amount]) => (
          <div key={name}>
            <div className="flex flex-wrap justify-between gap-2"><strong>{name}</strong>
              <span>{money(amount)} · {(100 * amount / income).toFixed(1)}%</span>
            </div>
            <progress aria-label={name} className="mt-2 block h-2 w-full accent-sky-600" max={income} value={amount} />
          </div>
        ))}
      </div>
    </>}
  </>
}
