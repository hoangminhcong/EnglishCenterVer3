import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, History, Pencil, Search, TicketPercent } from 'lucide-react'
import { matchText } from '@english-center/utils'
import type { TuitionQuote } from '@english-center/contracts'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { asMoney } from '@/services/api/workflowData'
import { dialog, feedback, search, select, table } from '@/shared/workflow'
import { audiences, promotionKey as key, promotionsApi, type Catalog, type Option, type Program, type Terms } from '../api/promotionsApi'
import { PromotionEditor, type Editor } from './PromotionEditor'
import './promotions.css'

const states = {
  RUNNING: 'Đang chạy', UPCOMING: 'Sắp diễn ra', PAUSED: 'Tạm dừng', DRAFT: 'Bản nháp',
  EXPIRED: 'Hết hạn', EXHAUSTED: 'Hết suất',
}
const formatter = new Intl.DateTimeFormat('vi-VN',{ timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })
const when = (v: string) => formatter.format(new Date(v))

export function TuitionCell({ price, quote }: {price: unknown; quote?: TuitionQuote}) {
  if (!quote || quote.originalPrice !== price) return <strong className="course-price">{asMoney(price)}</strong>
  return <div className="promo-price" title={quote.promotionName ?? ''}>
    {quote.discountAmount > 0 && <del>{asMoney(price)}</del>}
    <div><strong>{asMoney(quote.finalPrice)}</strong><span>{quote.giftNote || quote.badge}</span></div>
  </div>
}

function UsageHistory({row,close}:{row: Program;close:()=>void}) {
  const usages = useQuery({queryKey:[...key,row.id],queryFn:()=>promotionsApi.history(row.id),staleTime:0})
  return dialog('Lịch sử dùng · '+row.terms.name,close,
    <div className="promo-history">
      {feedback(usages)}
      {usages.data && table(['Học viên / Lớp','Áp dụng','Giá gốc','Giảm','Sau giảm','Trạng thái'],
        usages.data.map(u=>({key:u.id,cells:[
          <div key="student" title={u.enrollmentCode}><b>{u.studentName}</b><small>{u.classCode} · {u.promotionCode ?? 'Tự động'}</small></div>,
          <time key="date" title={u.promotionName}>{when(u.appliedAt)}</time>,
          asMoney(u.originalPrice),u.giftNote ?? asMoney(u.discountAmount),<b key="paid">{asMoney(u.finalPrice)}</b>,
          u.cancelledAt ? <span key="void" title={when(u.cancelledAt)} className="state-pill slate">Đã hủy</span>
            : <span key="used" className="state-pill green">Đã dùng</span>,
        ]})),'Chưa có lượt sử dụng.')}
    </div>)
}

type Props = {
  catalog: Catalog
  courses: Option[]
  combos: Option[]
  adding: boolean
  endAdd: () => void
}

export function Promotions({catalog,courses,combos,adding,endAdd}:Props) {
  const {can} = useStaffAuth()
  const cache = useQueryClient()
  const [editor,setEditor] = useState<Editor | null>(null)
  const [history,setHistory] = useState<Program | null>(null)
  const [q,setQ] = useState('')
  const [status,setStatus] = useState('')
  const close = () => { setEditor(null);endAdd() }
  const save = useMutation({
    mutationFn:({terms,id}:{terms:Terms;id?:string}) => promotionsApi.save(terms,id),
    onSuccess:async () => { close();await cache.invalidateQueries({queryKey:key}) },
  })
  const toggle = useMutation({
    mutationFn:promotionsApi.toggle,
    onSettled:()=>cache.invalidateQueries({queryKey:key}),
  })
  const filtered = catalog.items.filter(({terms:t,state})=>
    matchText(t.name+' '+(t.code ?? ''),q) && (!status || status === state))
  const names = new Map([...courses,...combos].map(o=>[o.id,o.name]))
  function row(p: Program) {
    const t=p.terms
    const applies = t.scope === 'ALL' ? (t.stackable ? 'Tất cả khóa & combo' : 'Tất cả khóa lẻ')
      : [...t.courseIds,...t.comboIds].map(id=>names.get(id)).filter(Boolean).join(', ')
    const campus=catalog.campuses.find(c=>c.id===t.campusId)?.name
    const target=t.targetAudience==='EARLY_BIRD' ? 'Trước khai giảng ≥ '+t.earlyDays+' ngày'
      : t.targetAudience==='GROUP' ? 'Nhóm từ '+t.minGroupSize+' người' : audiences[t.targetAudience]
    const enabled=t.status==='ACTIVE'
    const change=()=>toggle.mutate(p)
    const label=(enabled?'Tạm dừng ':'Bật ')+t.name
    const actions=[
      {title:'Sửa',Icon:Pencil,ok:can('courses.update'),click:()=>{save.reset();setEditor({source:p})}},
      {title:'Nhân bản',Icon:Copy,ok:can('courses.create'),click:()=>{save.reset();setEditor({source:p,copy:true})}},
      {title:'Lịch sử dùng',Icon:History,ok:true,click:()=>setHistory(p)},
    ]
    return {key:p.id,cells:[
      <div key="name" className="promo-name" title={t.description}><b>{t.name}</b>
        <small>{t.code ? <code>{t.code}</code> : 'Tự động'} · Ưu tiên {t.priority}</small></div>,
      <div key="discount"><b className="promo-value">{t.discountType==='PERCENT' ? t.discountValue+'%' :
          t.discountType==='GIFT' ? 'Quà tặng' : asMoney(t.discountValue)}</b>
        <small>{t.giftNote || (t.maxDiscountAmount ? 'Tối đa '+asMoney(t.maxDiscountAmount) : '')}</small></div>,
      <div key="scope"><span className="promo-mobile-label">Phạm vi</span><strong>{applies}</strong><small>{campus ?? 'Mọi cơ sở'}</small></div>,
      <div key="condition"><span className="promo-mobile-label">Điều kiện</span>{target}<small>{t.minOrderAmount>0 && 'Từ '+asMoney(t.minOrderAmount)+' · '}{t.perStudentLimit} lượt / HV</small></div>,
      <div key="dates" className="promo-dates"><span>{when(t.startAt)}</span><span>→ {when(t.endAt)}</span>
        <small>{p.usedCount} / {t.usageLimit ?? '∞'} suất</small>
        {t.usageLimit && <progress aria-label="Tiến độ sử dụng" max={t.usageLimit} value={p.usedCount}/>}</div>,
      <div key="state" className="promo-state"><span className="state-pill" data-state={p.state}>{states[p.state]}</span>
        <button type="button" role="switch" aria-label={label} title={label} aria-checked={enabled}
          className="promo-switch" onClick={change} disabled={!can('courses.update') || toggle.isPending}/></div>,
      <div className="promo-actions" key="actions">{actions.map(({title,Icon,ok,click})=>
        <button key={title} type="button" title={title} aria-label={title+' '+t.name} disabled={!ok} onClick={click}>
          <Icon size={16} aria-hidden="true"/></button>)}</div>,
    ]}
  }
  return <div className="promo-panel tab-panel">
    <div className="wf-bar staff-filter-panel">
      {search('Tìm chương trình hoặc mã',q,setQ,{icon:<Search size={16}/>})}
      {select('Trạng thái',status,setStatus,Object.entries(states),'Tất cả trạng thái')}
    </div>
    {feedback(toggle)}
    {!catalog.items.length ? <div className="promo-empty">
      <TicketPercent size={34} aria-hidden="true"/>
      <h2>Chưa có chương trình ưu đãi</h2>
      <p>Chọn “Thêm ưu đãi” để tạo giảm giá tự động, mã ưu đãi hoặc quà tặng.</p>
    </div> : table(['Chương trình','Mức giảm','Phạm vi','Điều kiện','Thời hạn & lượt dùng','Trạng thái','Thao tác'],
      filtered.map(row),'Không tìm thấy ưu đãi phù hợp.')}
    {(adding || editor) && <PromotionEditor {...editor} courses={courses} combos={combos} campuses={catalog.campuses}
      close={()=>{if (!save.isPending) {save.reset();close()}}}
      onSave={(terms,id)=>save.mutate({terms,id})} pending={save.isPending} error={save.error}/>}
    {history && <UsageHistory row={history} close={()=>setHistory(null)}/>}
  </div>
}
