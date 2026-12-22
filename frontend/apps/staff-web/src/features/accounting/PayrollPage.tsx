import { useState } from 'react'
import { Banknote, CheckCircle2, Clock3, LockKeyhole, Settings2, UnlockKeyhole } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { dialog, feedback, formActions, table, tabs, values } from '@/shared/workflow'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { accountingApi, dateLabel, money, type Line, type Payroll, payrollCommands, useAccounting, usePosting } from './accountingApi'
import { Fields, Kpis, type PeriodProps, PrintActions } from './shared'

const roles = { TEACHER: 'Giảng viên', ACADEMIC: 'Giáo vụ', SALES: 'Tư vấn / Sale' }
type Action = 'config' | 'lock' | 'edit' | 'pay' | 'slip'
type Save = ReturnType<typeof usePosting>
type FormProps = { data: Payroll; month: string; save: Save; close: () => void }

function amount(label: string, name: string, value: number | undefined, min = 0, percent = false) {
  return <label className="wf-field">{label}
    <input name={name} type="number" min={min} max={percent ? 100 : 999999999} step={percent ? 0.01 : 1}
      required defaultValue={value} placeholder={percent ? 'Nhập tỷ lệ' : 'Nhập số tiền'} />
  </label>
}

function SettingsForm({ data, month, close, save }: FormProps) {
  const { rates, courses } = data
  const [course, setCourse] = useState('')
  const [prices, setPrices] = useState<Record<string, string>>({})
  const price = prices[course] ?? rates.teacher[course] ?? ''
  return <form className="finance-form" onSubmit={event => {
    const v = values(event)
    const changes = Object.entries(prices).filter(([, value]) => value !== '')
    save.mutate(() => payrollCommands(month, data).configure({
      teacher: Object.fromEntries(changes.map(([id, value]) => [id, Number(value)])),
      academicBase: Number(v.academicBase), perClass: Number(v.perClass),
      salesBase: Number(v.salesBase), percent: Number(v.percent),
    }, !!v.apply), { onSuccess: close })
  }}>
    <fieldset className="finance-panel">
      <legend>Đơn giá giảng viên</legend>
      <div className="finance-pair">
        <label className="wf-field">Khóa học
          <select value={course} onChange={event => setCourse(event.target.value)}>
            <option value="">Chọn khóa học</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="wf-field">Đơn giá (VNĐ / buổi)
          <input type="number" disabled={!course} required={!!course} value={price} min={1} max={999999999}
            placeholder="Nhập số tiền" onChange={e => setPrices({ ...prices, [course]: e.target.value })} />
        </label>
      </div>
      <p className="mt-2 text-xs text-slate-600">{courses.length
        ? 'Có thể chọn lần lượt nhiều khóa trước khi lưu. Mỗi khóa giữ đơn giá riêng.'
        : 'Chưa có khóa học trong danh mục.'}</p>
      {courses.filter(c => prices[c.id]).map(c => (
        <div className="mt-2 flex justify-between gap-2 text-sm" key={c.id}>
          <span>{c.name}</span><strong>{money(Number(prices[c.id]))}</strong>
        </div>
      ))}
    </fieldset>
    <fieldset className="finance-panel">
      <legend>Định mức Giáo vụ</legend>
      <div className="finance-pair">
        {amount('Lương cứng (VNĐ / tháng)', 'academicBase', rates.academicBase)}
        {amount('Phụ cấp quản lý (VNĐ / lớp)', 'perClass', rates.perClass)}
      </div>
    </fieldset>
    <fieldset className="finance-panel">
      <legend>Định mức Tư vấn tuyển sinh</legend>
      <div className="finance-pair">
        {amount('Lương cứng (VNĐ / tháng)', 'salesBase', rates.salesBase)}
        {amount('Hoa hồng trên thực thu đã duyệt (%)', 'percent', rates.percent, 0, true)}
      </div>
    </fieldset>
    <label className="flex items-start gap-3 rounded-xl bg-sky-50 p-3 text-sm">
      <input type="checkbox" name="apply" defaultChecked className="mt-0.5 size-4 shrink-0" />
      Áp dụng định mức cho các dòng chờ chi kỳ {dateLabel(month)}, kể cả dòng đã điều chỉnh riêng.
      Giữ nguyên các phiếu đã chi.
    </label>
    {feedback(save)}
    {formActions(close, save.isPending, 'Lưu cấu hình')}
  </form>
}

function EditForm({ data, month, close, save, line }: FormProps & { line: Line }) {
  const [preview, setPreview] = useState(line.total)
  return <form className="finance-form" onChange={event => {
    const v = new FormData(event.currentTarget)
    const teaching = line.teaching.reduce((sum, t) => sum + t.sessions * Number(v.get(t.courseId)), 0)
    setPreview(Number(v.get('base')) + line.classes * Number(v.get('perClass')) +
      Math.round(line.revenue * Math.round(Number(v.get('percent')) * 100) / 10000) + teaching)
  }} onSubmit={event => {
    const v = values(event)
    save.mutate(() => payrollCommands(month, data).edit({
      ...line, base: Number(v.base), perClass: Number(v.perClass ?? 0), percent: Number(v.percent ?? 0),
      teaching: line.teaching.map(t => ({ ...t, rate: Number(v[t.courseId]) })),
    }), { onSuccess: close })
  }}>
    <strong>{line.name} · {roles[line.role]} · {dateLabel(month)}</strong>
    {line.teaching.map(t => <div key={t.courseId}>
      {amount(t.course + ' · ' + t.sessions + ' buổi (VNĐ / buổi)', t.courseId, t.rate || undefined, 1)}
    </div>)}
    {amount(line.role === 'TEACHER' ? 'Phụ cấp (VNĐ)' : 'Lương cứng (VNĐ)', 'base', line.base)}
    {line.role === 'ACADEMIC' && amount('Phụ cấp mỗi lớp (VNĐ) · ' + line.classes + ' lớp', 'perClass', line.perClass)}
    {line.role === 'SALES' && amount('Hoa hồng (%) · ' + money(line.revenue) + ' thực thu', 'percent', line.percent, 0, true)}
    <strong>Tạm tính {money(preview)}</strong>
    {feedback(save)}
    {formActions(close, save.isPending)}
  </form>
}

function Slip({ line, month }: { line: Line; month: string }) {
  return <div className="finance-print">
    <h2>Phiếu lương tháng {dateLabel(month)}</h2>
    <p>{line.name} · {line.employeeCode} · {roles[line.role]} · {line.branch}</p>
    <Fields rows={[
      [line.role === 'TEACHER' ? 'Phụ cấp' : 'Lương cứng', money(line.base)],
      ...line.teaching.map(t => [t.course + ' · ' + t.sessions + ' × ' + money(t.rate), money(t.sessions * t.rate)] as [string, string]),
      ...(line.role === 'ACADEMIC' ? [['Quản lý ' + line.classes + ' lớp × ' + money(line.perClass),
        money(line.classes * line.perClass)] as [string, string]] : []),
      ...(line.role === 'SALES' ? [['Hoa hồng ' + line.percent + '% × ' + money(line.revenue),
        money(line.total - line.base)] as [string, string]] : []),
      ['Thực nhận', <strong key="total">{money(line.total)}</strong>],
      ['Trạng thái', line.paid ? 'Đã chi trả' : 'Chờ chi trả'],
    ]} />
  </div>
}

export function PayrollPage({ month, picker, current }: PeriodProps) {
  const query = useAccounting('payroll', month, accountingApi.payroll)
  const { data } = query
  const { can } = useStaffAuth()
  const save = usePosting()
  const [role, setRole] = useState<Line['role']>('TEACHER')
  const [modal, setModal] = useState<{ action: Action; line?: Line; snapshot: Payroll }>()
  const { action, line } = modal ?? {}
  const open = (type: Action, person?: Line) => {
    save.reset()
    if (data) setModal({ action: type, line: person, snapshot: data })
  }
  const close = () => setModal(undefined)
  const cancel = () => { if (!save.isPending) close() }
  const all = data?.lines ?? []
  const total = all.reduce((sum, l) => sum + l.total, 0)
  const paid = all.filter(l => l.paid)
  const disbursed = paid.reduce((sum, l) => sum + l.total, 0)
  const editable = can('finance.payroll.update') && data && !data.locked
  const lockTitle = data?.locked ? 'Mở lại kỳ lương' : 'Khóa sổ kỳ lương'
  return <>
    <PageHeader title="Trả lương nhân sự" actions={<>
      {editable && <button onClick={() => open('config')}><Settings2 size={16} aria-hidden /> Cấu hình đơn giá</button>}
      {can('finance.payroll.lock') && data && <button className="primary staff-action-shine" onClick={() => open('lock')}>
        {data.locked ? <UnlockKeyhole size={16} aria-hidden /> : <LockKeyhole size={16} aria-hidden />}{lockTitle}
      </button>}
    </>} />
    <div className="wf-bar staff-filter-panel">
      {picker}
      {data && <strong className="self-center">{data.locked ? 'Đã khóa sổ' : 'Kỳ đang mở'}</strong>}
      <button disabled={query.isFetching} onClick={() => void query.refetch()}>Cập nhật dữ liệu</button>
    </div>
    {feedback(query)}
    {save.isSuccess && <p role="status">Đã cập nhật bảng lương.</p>}
    {data && <>
      <Kpis cards={[
        [Banknote, 'Tổng quỹ lương', total, all.length + ' nhân sự'],
        [CheckCircle2, 'Đã chi trả', disbursed, paid.length + ' nhân sự đã nhận lương'],
        [Clock3, 'Chờ chi trả', total - disbursed, (all.length - paid.length) + ' nhân sự chưa chi'],
      ]} />
      {tabs((Object.keys(roles) as Line['role'][]).map(r => [r, roles[r] + ' (' + all.filter(l => l.role === r).length + ')']),
        role, setRole, 'Nhóm nhân sự')}
      {table(['Nhân sự', 'Cơ sở', role === 'TEACHER' ? 'Buổi dạy × đơn giá' : 'Lương cứng',
        role === 'SALES' ? 'Thực thu × hoa hồng' : 'Phụ cấp', 'Thực nhận', 'Trạng thái', 'Thao tác'],
        all.filter(l => l.role === role).map(l => {
          const missing = l.teaching.some(t => !t.rate)
          return { key: l.employeeId, cells: [
            <div key="name"><strong>{l.name}</strong><br />{l.employeeCode}</div>, l.branch,
            role === 'TEACHER' ? (l.teaching.length ? l.teaching.map(t =>
              <div key={t.courseId}>{t.course} · {t.sessions} × {t.rate ? money(t.rate) :
                <strong className="text-amber-800">Chưa có giá</strong>}</div>) : 'Chưa có buổi dạy') : money(l.base),
            role === 'TEACHER' ? money(l.base) : role === 'ACADEMIC' ? l.classes + ' lớp × ' + money(l.perClass)
              : money(l.revenue) + ' × ' + l.percent + '% = ' + money(l.total - l.base),
            <strong key="total">{money(l.total)}</strong>, l.paid ? 'Đã chi trả' : 'Chờ chi trả',
            <div className="wf-buttons" key="actions">
              {!l.paid && editable && <button onClick={() => open('edit', l)}>Điều chỉnh</button>}
              {!l.paid && !data.locked && can('finance.payroll.pay') &&
                <button className="primary" disabled={missing || l.total <= 0 || month > current}
                  onClick={() => open('pay', l)}>Xác nhận chi</button>}
              <button onClick={() => open('slip', l)}>Phiếu lương</button>
            </div>,
          ] }
        }))}
    </>}
    {modal && action === 'config' && dialog('Cấu hình đơn giá & định mức lương', cancel,
      <SettingsForm data={modal.snapshot} month={month} save={save} close={close} />)}
    {modal && action === 'edit' && line && dialog('Điều chỉnh lương', cancel,
      <EditForm data={modal.snapshot} month={month} save={save} close={close} line={line} />)}
    {action === 'slip' && line && dialog('Chi tiết phiếu lương', close, <>
      <Slip line={line} month={month} /><PrintActions close={close} />
    </>)}
    {modal && (action === 'lock' || action === 'pay') && dialog(action === 'pay' ? 'Xác nhận chi lương' : lockTitle, cancel,
      <form className="finance-form" onSubmit={event => {
        event.preventDefault()
        const command = payrollCommands(month, modal.snapshot)
        save.mutate(() => line ? command.pay(line) : command.lock(), { onSuccess: close })
      }}>
        {line ? <>
          <Slip line={line} month={month} />
          <p>Chỉ xác nhận khi đã chuyển khoản. Phiếu đã chi không thể chỉnh sửa.</p>
        </> : <p>{modal.snapshot.locked ? 'Cho phép chỉnh sửa và chi các dòng còn chờ trong kỳ ' :
          'Tạm dừng chỉnh sửa và chi trả cho toàn bộ kỳ '}{dateLabel(month)}?</p>}
        {feedback(save)}
        {formActions(cancel, save.isPending, line ? 'Đã chuyển khoản' : lockTitle)}
      </form>)}
  </>
}
