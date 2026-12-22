import { useState, type FormEvent } from 'react'
import { CalendarDays, SlidersHorizontal, Tag } from 'lucide-react'
import { dialog, feedback, formActions, select } from '@/shared/workflow'
import { audiences, type Option, type Program, type Terms } from '../api/promotionsApi'

const scopes = { ALL: 'Tất cả', COURSE: 'Khóa học cụ thể', COMBO: 'Combo cụ thể', BOTH: 'Khóa học và combo cụ thể' }
const discounts = { PERCENT: 'Phần trăm (%)', FIXED_AMOUNT: 'Số tiền (đ)', GIFT: 'Quà tặng' }
const modes = { AUTO: 'Tự động', VOUCHER: 'Nhập mã' }
const statuses = { DRAFT: 'Bản nháp', ACTIVE: 'Bật theo lịch', PAUSED: 'Tạm dừng' }
export type Editor = { source?: Program; copy?: boolean }
type Props = Editor & {
  courses: Option[]
  combos: Option[]
  campuses: Option[]
  close: () => void
  onSave: (input: Terms, id?: string) => void
  pending: boolean
  error: Error | null
}

// datetime-local không mang múi giờ. Luôn hiển thị và gửi theo giờ Việt Nam.
const localTime = (time: number) => new Date(time + 7 * 3600000).toISOString().slice(0, 16)

function pick<T extends string>(label: string, value: T, change: (value: T) => void,
    options: Record<T, string>, disabled = false) {
  return select(label, value, v => change(v as T), Object.entries<string>(options), '', disabled)
}

function targets(label: string, name: string, options: Option[], chosen: string[]) {
  return <fieldset className="promo-targets wf-wide">
    <legend>{label}</legend>
    <div>
      {options.map(o => <label key={o.id}>
        <input type="checkbox" name={name} value={o.id} defaultChecked={chosen.includes(o.id)} />
        {o.name}
      </label>)}
      {!options.length && <small>Chưa có lựa chọn phù hợp.</small>}
    </div>
  </fieldset>
}

export function PromotionEditor({ source, copy, courses, combos, campuses, close, onSave, pending, error }: Props) {
  const t = source?.terms
  const edit = source && !copy ? source : undefined
  const locked = edit?.everUsed
  const [mode, setMode] = useState<Terms['applyMode']>(t?.applyMode ?? 'AUTO')
  const [discount, setDiscount] = useState<Terms['discountType']>(t?.discountType ?? 'PERCENT')
  const [scope, setScope] = useState<Terms['scope']>(t?.scope ?? 'ALL')
  const [audience, setAudience] = useState<Terms['targetAudience']>(t?.targetAudience ?? 'ALL')
  const [campus, setCampus] = useState(t?.campusId ?? '')
  const [status, setStatus] = useState<Terms['status']>(copy ? 'DRAFT' : t?.status ?? 'ACTIVE')
  const [problem, setProblem] = useState('')
  const [now] = useState(Date.now)
  const hasCourses = scope === 'COURSE' || scope === 'BOTH'
  const hasCombos = scope === 'COMBO' || scope === 'BOTH'
  const percent = discount === 'PERCENT'
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const str = (key: string) => String(data.get(key) ?? '').trim()
    const num = (key: string) => Number(str(key))
    const courseIds = data.getAll('courseIds').map(String)
    const comboIds = data.getAll('comboIds').map(String)
    if ((hasCourses && !courseIds.length) || (hasCombos && !comboIds.length))
      return setProblem('Chọn ít nhất một mục cho mỗi phạm vi áp dụng.')
    const startAt = str('startAt') + ':00+07:00'
    const endAt = str('endAt') + ':00+07:00'
    if (Date.parse(endAt) <= Date.parse(startAt)) return setProblem('Thời điểm kết thúc phải sau thời điểm bắt đầu.')
    if (!str('name') || (mode === 'VOUCHER' && !str('code')) || (discount === 'GIFT' && !str('giftNote')))
      return setProblem('Vui lòng điền đầy đủ thông tin bắt buộc.')
    setProblem('')
    onSave({
      name: str('name'), description: str('description'), applyMode: mode, priority: num('priority'),
      code: mode === 'VOUCHER' ? str('code').toUpperCase() : null,
      discountType: discount, discountValue: num('discountValue'),
      maxDiscountAmount: percent && str('cap') ? num('cap') : null, giftNote: str('giftNote') || null,
      minOrderAmount: num('minOrder'), targetAudience: audience, minGroupSize: num('group') || 2,
      earlyDays: num('early') || 1, campusId: campus || null, scope, courseIds, comboIds,
      stackable: data.has('stackable'), startAt, endAt, usageLimit: num('quota') || null,
      perStudentLimit: num('limit'), status, version: edit?.terms.version,
    }, edit?.id)
  }
  return dialog(copy ? 'Nhân bản ưu đãi' : edit ? 'Sửa ưu đãi' : 'Thêm ưu đãi', close,
    <form className="promo-editor" onSubmit={submit}>
      <h3><Tag size={17}/> Chương trình và mức giảm</h3>
      {locked && <p>Đã có lịch sử sử dụng. Hãy nhân bản nếu cần đổi mã, mức giảm hoặc quà tặng.</p>}
      <div className="wf-grid">
        <label className="wf-field wf-wide">Tên chương trình *
          <input name="name" maxLength={180} required defaultValue={copy ? (t?.name + ' (bản sao)').slice(0, 180) : t?.name}
            placeholder="Ví dụ: Ưu đãi đầu năm học" />
        </label>
        {pick('Cách áp dụng', mode, setMode, modes, locked)}
        {mode === 'VOUCHER' && <label className="wf-field">Mã ưu đãi *
          <input name="code" required pattern="[A-Za-z0-9_\-]+" maxLength={48} placeholder="VD: TOEIC20"
            readOnly={locked} defaultValue={copy ? '' : t?.code ?? ''} />
        </label>}
        {pick('Loại ưu đãi', discount, setDiscount, discounts, locked)}
        {discount === 'GIFT' ? <label className="wf-field">Quà tặng *
          <input name="giftNote" required maxLength={300} readOnly={locked} defaultValue={t?.giftNote ?? ''}/>
        </label> : <label key={discount} className="wf-field">Mức giảm ({percent ? '%' : 'đ'}) *
          <input name="discountValue" type="number" required step={percent ? 0.01 : 1} min={percent ? 0.01 : 1}
            max={percent ? 100 : 999999999999999} readOnly={locked} defaultValue={t?.discountType === discount ? t.discountValue : undefined}/>
        </label>}
        {percent && <label className="wf-field">Giảm tối đa (đ)
          <input name="cap" type="number" min="1" readOnly={locked} defaultValue={t?.maxDiscountAmount ?? ''} placeholder="Không giới hạn"/>
        </label>}
        <label className="wf-field">Độ ưu tiên (số lớn trước)
          <input name="priority" type="number" required min="0" defaultValue={t?.priority ?? 0}/>
        </label>
        <label className="wf-field wf-wide">Mô tả
          <input name="description" maxLength={1500} defaultValue={t?.description}/>
        </label>
      </div>
      <h3><SlidersHorizontal size={17}/> Phạm vi và điều kiện</h3>
      <div className="wf-grid">
        {pick('Áp dụng cho', scope, setScope, scopes)}
        {select('Cơ sở',campus,setCampus,campuses.map(b => [b.id,b.name]),'Tất cả cơ sở')}
        {hasCourses && targets('Chọn khóa học', 'courseIds', courses, t?.courseIds ?? [])}
        {hasCombos && targets('Chọn combo', 'comboIds', combos, t?.comboIds ?? [])}
        {scope !== 'COURSE' && <label className="wf-wide promo-check">
          <input type="checkbox" name="stackable" required={hasCombos} defaultChecked={t?.stackable}/>
          Cho phép giảm thêm trên giá combo{hasCombos ? ' *' : ' (bỏ chọn để chỉ áp dụng cho khóa lẻ)'}
        </label>}
        {pick('Đối tượng', audience, setAudience, audiences)}
        {audience === 'GROUP' && <label className="wf-field">Số người tối thiểu
          <input name="group" type="number" required min="2" max="100" defaultValue={t?.minGroupSize ?? 2}/>
        </label>}
        {audience === 'EARLY_BIRD' && <label className="wf-field">Trước khai giảng ít nhất (ngày)
          <input name="early" type="number" required min="1" max="365" defaultValue={t?.earlyDays ?? 7}/>
        </label>}
        <label className="wf-field">Học phí tối thiểu (đ)
          <input name="minOrder" type="number" min="0" defaultValue={t?.minOrderAmount ?? 0}/>
        </label>
      </div>
      <h3><CalendarDays size={17}/> Thời hạn và số suất · Giờ Việt Nam</h3>
      <div className="wf-grid">
        <label className="wf-field">Bắt đầu *
          <input type="datetime-local" required name="startAt" defaultValue={localTime(edit ? Date.parse(edit.terms.startAt) : now)}/>
        </label>
        <label className="wf-field">Kết thúc *
          <input type="datetime-local" required name="endAt" defaultValue={localTime(edit ? Date.parse(edit.terms.endAt) : now+30*86400000)}/>
        </label>
        <label className="wf-field">Tổng số suất
          <input name="quota" type="number" min={Math.max(1,edit?.usedCount ?? 0)} defaultValue={t?.usageLimit ?? ''} placeholder="Không giới hạn"/>
        </label>
        <label className="wf-field">Lượt mỗi học viên *
          <input name="limit" type="number" required min="1" defaultValue={t?.perStudentLimit ?? 1}/>
        </label>
        {pick('Trạng thái', status, setStatus, statuses)}
      </div>
      {problem && <p role="alert" className="wf-error">{problem}</p>}
      {feedback({error})}
      {formActions(close,pending,edit ? 'Lưu thay đổi' : 'Tạo ưu đãi')}
    </form>,
  )
}
