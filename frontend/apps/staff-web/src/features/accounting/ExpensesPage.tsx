import { useState } from 'react'
import { Landmark, Plus, ReceiptText, Wallet } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { dialog, feedback, formActions, select, table, values } from '@/shared/workflow'
import { accountingApi, dateLabel, funds, money, options, categories, type Expense, type Fund, useAccounting, usePosting } from './accountingApi'
import { FundField, Kpis, type PeriodProps } from './shared'

export function ExpensesPage({ month, current, picker }: PeriodProps) {
  const query = useAccounting('expenses', month, accountingApi.expenses)
  const { data } = query
  const { can } = useStaffAuth()
  const save = usePosting()
  const [category, setCategory] = useState('')
  const [branch, setBranch] = useState('')
  const [method, setMethod] = useState('')
  const [id, setId] = useState('')
  const close = () => { if (!save.isPending) setId('') }
  const locations = new Map(data?.branches.map(b => [b.id, b.name]))
  const list = (data?.items ?? []).filter(item => (!branch || (item.branchId ?? 'shared') === branch)
    && (!category || item.category === category) && (!method || item.method === method))
  return <>
    <PageHeader title="Chi phí & Sổ quỹ" description="Số dư lũy kế từ các khoản đã ghi sổ đến hết kỳ."
      actions={can('finance.expenses.create') && <button className="primary staff-action-shine"
        disabled={!data} onClick={() => { save.reset(); setId(crypto.randomUUID()) }}>
        <Plus size={16} aria-hidden /> Tạo phiếu chi
      </button>} />
    {feedback(query)}
    {save.isSuccess && <p role="status">Đã ghi phiếu chi kỳ {dateLabel(current)}.</p>}
    {data && <Kpis cards={[
      [Wallet, 'Quỹ tiền mặt', data.cash, 'Tất cả cơ sở'],
      [Landmark, 'Quỹ ngân hàng', data.bank, 'Đã trừ lương chuyển khoản'],
      [ReceiptText, 'Chi vận hành · ' + dateLabel(month), data.items.reduce((n, i) => n + i.amountVnd, 0), 'Không gồm lương'],
    ]} />}
    <div className="wf-bar staff-filter-panel">
      {picker}
      {select('Danh mục chi', category, setCategory, Object.entries(categories), 'Tất cả danh mục')}
      {select('Cơ sở', branch, setBranch, [...options(data?.branches ?? []), ['shared', 'Chi chung']], 'Tất cả cơ sở')}
      {select('Nguồn quỹ', method, setMethod, Object.entries(funds), 'Tất cả')}
    </div>
    {data && table(['Mã phiếu', 'Danh mục', 'Nội dung chi', 'Cơ sở', 'Nguồn quỹ', 'Số tiền', 'Ngày chi'],
      list.map(item => ({
        key: item.id,
        cells: [item.code, categories[item.category], item.description, item.branchId ? locations.get(item.branchId) ?? 'Cơ sở đã ngừng hoạt động' : 'Chi chung',
          funds[item.method], <strong className="text-rose-700" key="amount">{money(-item.amountVnd)}</strong>, dateLabel(item.bookedOn)],
      })))}
    {id && dialog('Tạo phiếu chi vận hành', close, <form className="finance-form" onSubmit={event => {
      const v = values(event)
      save.mutate(() => accountingApi.expense({
        id, category: v.category as Expense['category'], branchId: v.branch || null, amountVnd: Number(v.amount),
        method: v.method as Fund, description: v.description!,
      }), { onSuccess: () => setId('') })
    }}>
      <label className="wf-field">Danh mục chi
        <select name="category" required defaultValue="">
          <option value="" disabled>Chọn danh mục</option>
          {Object.entries(categories).map(([k, label]) => <option value={k} key={k}>{label}</option>)}
        </select>
      </label>
      <label className="wf-field">Cơ sở
        <select name="branch"><option value="">Toàn hệ thống (chi chung)</option>
          {data?.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <FundField />
      <label className="wf-field">Số tiền (VNĐ)<input name="amount" type="number" min={1} max={999999999999} required /></label>
      <label className="wf-field">Nội dung chi<textarea name="description" required maxLength={500} /></label>
      <p>Ghi sổ vào kỳ {dateLabel(current)}.</p>
      {feedback(save)}
      {formActions(close, save.isPending, 'Lưu phiếu chi')}
    </form>)}
  </>
}
