import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { RotateCcw, Search } from 'lucide-react'
import { Pagination } from '@english-center/ui'
import { useCurrentTime } from '@/shared/time/useCurrentTime'
import { PageHeader } from '@/shared/components/PageHeader'
import { dialog, feedback, formActions, search, select, table, tabs, values } from '@/shared/workflow'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { accountingApi, dateLabel, funds, money, options, type Fund, type Payment, useAccounting, usePosting } from './accountingApi'
import { Fields, FundField, type PeriodProps, PrintActions } from './shared'

const labels = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REFUND: 'Hoàn tiền' }
const methodLabel = (item: Payment) => item.method ? funds[item.method] : 'Chưa xác nhận'

export function PaymentsPage({ month, picker, current }: PeriodProps) {
  const query = useAccounting('payments', month, accountingApi.payments)
  const { can } = useStaffAuth()
  const { todayYmdVn } = useCurrentTime()
  const [params] = useSearchParams()
  const [status, setStatus] = useState(params.get('status') === 'PENDING' ? 'PENDING' : '')
  const [branch, setBranch] = useState(params.get('branch') ?? '')
  const [method, setMethod] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const [receipt, setReceipt] = useState<Payment>()
  const [approval, setApproval] = useState<Payment>()
  const [refund, setRefund] = useState('')
  const [source, setSource] = useState('')
  const save = usePosting()
  const close = () => {
    if (save.isPending) return
    setReceipt(undefined)
    setApproval(undefined)
    setRefund('')
    save.reset()
  }
  const items = query.data?.items ?? []
  const matches = items.filter(p => (!branch || p.branchId === branch) && (!method || p.method === method)
    && [p.studentName, p.phone, p.code, p.originalCode, p.reference].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
  const list = matches.filter(p => !status || p.status === status)
  const eligible = items.filter(p => p.status === 'APPROVED' && p.refundableVnd > 0 && p.startDate > todayYmdVn)
  const original = eligible.find(p => p.id === source)
  const filter = (change: (v: string) => void) => (v: string) => { change(v); setPage(1) }
  const pageCount = Math.ceil(list.length / 20)
  const index = Math.min(page, pageCount || 1)
  const start = (index - 1) * 20
  return <>
    <PageHeader title="Lịch sử đóng tiền" description="Theo kỳ ghi sổ. Phiếu chờ duyệt hiển thị theo ngày ghi danh."
      actions={can('finance.refunds.create') &&
        <button className="primary staff-action-shine" disabled={!query.data} onClick={() => {
          save.reset()
          setSource('')
          setRefund(crypto.randomUUID())
        }}>
          <RotateCcw size={16} aria-hidden /> Tạo phiếu hoàn tiền
        </button>} />
    {tabs<string>([['', 'Tất cả (' + matches.length + ')'], ...Object.entries(labels).map(([id, label]) =>
      [id, label + ' (' + matches.filter(p => p.status === id).length + ')'] as const)], status, filter(setStatus))}
    <div className="wf-bar staff-filter-panel">
      {search('Tìm học viên hoặc mã phiếu', term, filter(setTerm), { icon: <Search size={16} /> })}
      {select('Cơ sở', branch, filter(setBranch), options(query.data?.branches ?? []), 'Tất cả cơ sở')}
      {select('Hình thức', method, filter(setMethod), Object.entries(funds), 'Tất cả')}
      {picker}
    </div>
    {feedback(query)}
    {save.isSuccess && <p role="status">Đã ghi sổ vào kỳ {dateLabel(current)}.</p>}
    {query.data && table(['Mã phiếu', 'Học viên', 'Khóa học / Combo', 'Số tiền', 'Hình thức', 'Sale', 'Ngày', 'Trạng thái', 'Thao tác'],
      list.slice(start, start + 20).map(p => ({
        key: p.id,
        cells: [
          <span className="finance-code" key="code">{p.code}</span>,
          <div key="person"><strong>{p.studentName}</strong><br />{p.phone} · {p.branch}</div>,
          p.product, <strong key="amount" className={p.status === 'REFUND' ? 'text-rose-700' : ''}>
            {money(p.status === 'REFUND' ? -p.amountVnd : p.amountVnd)}</strong>,
          methodLabel(p), p.sale || '—', dateLabel(p.bookedOn), labels[p.status],
          <div key="actions" className="wf-buttons">
            {p.status === 'PENDING' && can('finance.payments.update') &&
              <button className="primary" onClick={() => { save.reset(); setApproval(p) }}>Duyệt</button>}
            <button onClick={() => setReceipt(p)}>{p.status === 'APPROVED' ? 'Biên lai' : 'Chi tiết'}</button>
          </div>,
        ],
      })))}
    <Pagination page={index} totalPages={pageCount} onChange={setPage} />
    {receipt && dialog('Chi tiết phiếu', close, <>
      <div className="finance-print">
        <h2>{receipt.status === 'REFUND' ? 'Phiếu hoàn tiền' : receipt.status === 'PENDING' ? 'Chờ đối soát' : 'Biên lai thu học phí'}</h2>
        <Fields rows={[
          ['Mã phiếu', receipt.code], ['Ngày', dateLabel(receipt.bookedOn)], ['Học viên', receipt.studentName],
          ['Điện thoại', receipt.phone], ['Khóa học / Combo', receipt.product], ['Cơ sở', receipt.branch],
          ['Lớp', receipt.classCode], ['Khai giảng', dateLabel(receipt.startDate)],
          ['Sale phụ trách', receipt.sale || '—'], ['Hình thức', methodLabel(receipt)],
          ...(receipt.status === 'REFUND'
            ? [['Phiếu gốc', receipt.originalCode], ['Lý do', receipt.reason]] as [string, string][]
            : [['Giá gốc', money(receipt.originalVnd)], ['Ưu đãi', money(Math.max(0, receipt.originalVnd - receipt.amountVnd))],
               ['Mã giao dịch', receipt.reference || '—']] as [string, string][]),
          [labels[receipt.status], <strong key="total">{money(receipt.amountVnd)}</strong>],
        ]} />
      </div>
      {receipt.status !== 'PENDING' && <PrintActions close={close} />}
    </>)}
    {approval && dialog('Duyệt phiếu thu', close, <form className="finance-form" onSubmit={event => {
      const fields = values(event)
      save.mutate(() => accountingApi.approve(approval, fields.method as Fund, fields.reference ?? ''),
        { onSuccess: () => setApproval(undefined) })
    }}>
      <p>{approval.studentName} · {approval.product} · {approval.branch}</p>
      <strong>Xác nhận đã thu đủ {money(approval.amountVnd)} vào kỳ {dateLabel(current)}</strong>
      <FundField initial={approval.method} />
      <label className="wf-field">Mã giao dịch (nếu có)<input name="reference" maxLength={100} /></label>
      {feedback(save)}
      {formActions(close, save.isPending, 'Xác nhận đã thu')}
    </form>)}
    {refund && dialog('Tạo phiếu hoàn tiền', close, <form className="finance-form" onSubmit={event => {
      const fields = values(event)
      if (!original) return
      save.mutate(() => accountingApi.refund(refund, original.enrollmentId, fields.method as Fund, Number(fields.amount), fields.reason!),
        { onSuccess: () => setRefund(''), onError: () => { void query.refetch() } })
    }}>
      <p>Chỉ được hoàn học phí trước ngày khai giảng.</p>
      {eligible.length > 0 ? (
        <label className="wf-field">Phiếu đã duyệt kỳ {dateLabel(month)}
          <select required value={original?.id ?? ''} disabled={save.isPending} onChange={event => {
            save.reset()
            setSource(event.target.value)
          }}>
            <option value="">Chọn phiếu thu gốc</option>
            {eligible.map(p => <option value={p.id} key={p.id}>
              {p.code} · {p.studentName} · {p.classCode} · {p.product} · {money(p.refundableVnd)}
            </option>)}
          </select>
        </label>
      ) : <p>Kỳ này không còn phiếu đủ điều kiện hoàn. Hãy kiểm tra lại kỳ thu gốc.</p>}
      {original && <div className="finance-form" key={original.id}>
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950" role="status">
          <strong>{original.classCode} · {original.branch} · Khai giảng {dateLabel(original.startDate)}</strong>
          <p>{original.refundableVnd === original.amountVnd
            ? 'Khi xác nhận, hệ thống sẽ hủy ghi danh của ' + original.studentName + ' và đưa học viên ra khỏi lớp, kể cả khi chỉ hoàn một phần.'
            : 'Ghi danh đã được hủy. Bạn có thể hoàn tiếp số tiền còn lại trước ngày khai giảng.'}</p>
        </div>
        <label className="wf-field">Số tiền hoàn (VNĐ) · Tối đa {money(original.refundableVnd)}
          <input name="amount" required type="number" min="1" max={original.refundableVnd} />
        </label>
        <FundField />
        <label className="wf-field">Lý do hoàn tiền<textarea name="reason" required maxLength={500} /></label>
        <p>Khoản hoàn sẽ được ghi sổ vào kỳ {dateLabel(current)}.</p>
      </div>}
      {feedback(save)}
      {original ? formActions(close, save.isPending, 'Xác nhận hoàn tiền')
        : <div className="wf-actions"><button type="button" onClick={close}>Đóng</button></div>}
    </form>)}
  </>
}
