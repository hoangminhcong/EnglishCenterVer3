import { TicketPercent, Users } from 'lucide-react'
import { select } from '@/shared/workflow'
import type { PromotionChoice } from '../services/salesApi'

type Props = {
  options: PromotionChoice[]
  selected?: PromotionChoice
  value: string
  choose: (id: string) => void
  size: string
  setSize: (value: string) => void
  voucher: string
  setVoucher: (value: string) => void
}

function label(p: PromotionChoice) {
  return [p.name, p.giftNote || p.badge, p.minGroupSize && 'Nhóm từ ' + p.minGroupSize + ' người',
    p.campus, p.earlyDays && 'Trước khai giảng ≥ ' + p.earlyDays + ' ngày',
    p.applyMode === 'VOUCHER' && 'Cần mã'].filter(Boolean).join(' · ')
}

export function RegistrationPromotion({ options, selected, value, choose, size, setSize, voucher, setVoucher }: Props) {
  const minimum = selected?.minGroupSize
  const items: [string, string][] = options.map(p => [p.promotionId, label(p)])
  if (value && !selected) items.push([value, 'Ưu đãi đã hết hiệu lực'])
  return (
    <div className="min-w-0 basis-full border-t border-emerald-700/15 pt-3">
      <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-3">
        <div className={minimum && selected?.applyMode === 'VOUCHER' ? 'min-w-0' :
          minimum || selected?.applyMode === 'VOUCHER' ? 'min-w-0 md:col-span-2' : 'min-w-0 md:col-span-3'}>
          {select('Chọn ưu đãi', value, choose, items, 'Tự động xét ưu đãi')}
        </div>
        {minimum && (
          <label className="wf-field">
            Số người trong nhóm
            <input type="number" required min={minimum} max={100} step={1} value={size}
              placeholder={'Từ ' + minimum + ' người'} onChange={event => setSize(event.target.value)} />
          </label>
        )}
        {selected?.applyMode === 'VOUCHER' && (
          <label className="wf-field">
            Mã ưu đãi
            <input required maxLength={48} value={voucher} autoComplete="off" placeholder="Nhập mã của học viên"
              onChange={event => setVoucher(event.target.value)} />
          </label>
        )}
      </div>
      <div className="mt-2.5 flex items-start gap-2 text-[13px] font-medium text-emerald-800" role="status">
        {minimum ? <Users size={17} className="mt-0.5 shrink-0" /> : <TicketPercent size={17} className="mt-0.5 shrink-0" />}
        <div className="min-w-0 break-words">
          {selected ? (minimum ? 'Chọn cùng ưu đãi khi ghi danh từng người. Mỗi học viên dùng một suất.' :
            'Bước 3 chỉ hiển thị các lớp áp dụng ưu đãi này.') : value ?
            <span className="text-amber-800">Hãy chọn lại ưu đãi để tiếp tục.</span> : options.length ?
            'Với nhóm, chọn ưu đãi và nhập số người khi ghi danh từng học viên.' :
            'Chưa có ưu đãi phù hợp với khách hàng và các lớp còn chỗ.'}
          {minimum && size && (!Number.isInteger(Number(size)) || Number(size) < minimum || Number(size) > 100) &&
            <p role="alert" className="text-amber-800">Nhập số nguyên từ {minimum} đến 100.</p>}
        </div>
      </div>
    </div>
  )
}
