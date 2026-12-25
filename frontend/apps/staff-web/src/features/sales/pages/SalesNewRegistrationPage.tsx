import { staffDestination } from '@/services/permissions/permissions.config'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState, useRef, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Pagination } from '@english-center/ui'
import { useRegistrationLeads, useSalesQuery, useSalesSave } from '../hooks/useSalesCrm'
import { trainingApi } from '@/features/training/api/trainingApi'
import { salesApi } from '../services/salesApi'
import { RegistrationPromotion } from './RegistrationPromotion'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import {
  rows,
  text,
  object,
  keyOf,
  asMoney,
  type Row,
} from '@/services/api/workflowData'
import { search, select, choices, table, feedback } from '@/shared/workflow'
export function SalesNewRegistrationPage() {
  const [params] = useSearchParams()
  const edit = params.get('edit') ?? ''
  const current = useSalesQuery(['registration', edit], () => salesApi.registration(edit), !!edit)
  return (
    <ThemedSection as="section" theme="green" className="wf sales-page">
      <PageHeader title="Đăng ký khóa học" />
      {edit && !current.data
        ? feedback(current)
        : <RegistrationForm key={edit} edit={edit} initial={object(current.data)} />}
    </ThemedSection>
  )
}

function RegistrationForm({ edit, initial }: { edit: string; initial: Row }) {
  const nav = useNavigate()
  const { session } = useStaffAuth()
  const [version] = useState(initial.version)
  const [step, setStep] = useState(0),
    [page, setPage] = useState(1),
    [q, setQ] = useState(''),
    [lead, setLead] = useState(text(initial, 'leadId')),
    [kind, setKind] = useState(text(initial, 'kind') || 'SINGLE'),
    [product, setProduct] = useState(text(initial, 'comboId', 'courseId')),
    [cls, setCls] = useState(text(initial, 'classId')),
    [method, setMethod] = useState(text(initial, 'paymentMethod')),
    [branch, setBranch] = useState(''),
    [schedule, setSchedule] = useState('')
  const customer = { kind, leadId: lead, ...(edit ? { registrationId: edit } : {}) }
  const leads = useRegistrationLeads(q, page, edit, step === 0),
    products = useSalesQuery(['options', customer], () => salesApi.options(customer), !!lead && step <= 1)
  const options = rows(products.data, 'products'),
    combo = kind === 'COMBO',
    productKey = combo ? 'comboId' : 'courseId',
    selected = options.find((r) => keyOf(r, productKey) === product) ?? {}
  const selectionParams = { ...customer, [productKey]: product }
  const detail = useSalesQuery(['options', selectionParams],
    () => salesApi.options(selectionParams), !!product && !!lead && step === 1)
  const active = { ...selected, ...object(detail.data) },
    first = combo
      ? text(active, 'firstCourseId') || keyOf(rows(active.orderedCourses)[0] ?? {}, 'courseId')
      : product
  const classLocked = !!edit && initial.canChangeClass === false
  const filter = { courseId: first, branchId: branch, scheduleId: schedule, availableOnly: true }
  const pickingClass = step === 2 && !classLocked
  const branches = useSalesQuery(['branches'], salesApi.branches, pickingClass),
    slots = useSalesQuery(['slots'], trainingApi.slots, pickingClass),
    classes = useSalesQuery(['classes', filter], () => salesApi.classes(filter), pickingClass && !!first)
  const scheduleOptions: [string, string][] = (slots.data ?? []).map((slot) => [
    slot.scheduleId,
    `${slot.studyDays} - ${slot.startTime}`,
  ])
  const [promotionId, setPromotionId] = useState('')
  const [voucher, setVoucher] = useState('')
  const [group, setGroup] = useState('')
  const [applied, setApplied] = useState({voucherCode: '', groupSize: 1})
  const promotions = detail.data?.promotions ?? []
  const promotion = promotions.find(p => p.promotionId === promotionId)
  const minimum = promotion?.minGroupSize
  const validSelection = !promotionId || (!!promotion &&
    (!minimum || (Number.isInteger(Number(group)) && Number(group) >= minimum && Number(group) <= 100)) &&
    (promotion.applyMode !== 'VOUCHER' || !!voucher.trim()))
  const choosePromotion = (id: string) => {
    setPromotionId(id)
    setVoucher('')
    setGroup('')
    setApplied({voucherCode: '', groupSize: 1})
    setBranch('')
    setSchedule('')
    if (id && !classLocked && !promotions.find(p => p.promotionId === id)?.classIds.includes(cls)) setCls('')
  }
  const chooseProduct = (id: string) => {
    choosePromotion('')
    setProduct(id)
    setCls('')
  }
  const availableClasses = classLocked ? [initial] : rows(classes.data).filter(row =>
    !promotion || promotion.classIds.includes(keyOf(row,'classId')))
  // Khi sửa, lớp đang giữ chỗ vẫn có thể đã đủ sĩ số.
  if (edit && !promotion && !classLocked && !branch && !schedule && first === initial.courseId && classes.isSuccess &&
      !availableClasses.some(row => row.classId === initial.classId)) {
    availableClasses.unshift(initial)
  }
  const selectedClass = classLocked ? text(initial, 'classId') : cls
  const selection = {voucherCode: voucher.trim().toUpperCase(), groupSize: minimum || voucher.trim() ? Number(group || 1) : 1}
  const unchanged = !!edit && initial.leadId === lead && initial.classId === selectedClass &&
    initial.kind === kind && initial[productKey] === product
  const dirty = !unchanged && !promotionId && (selection.voucherCode !== applied.voucherCode || selection.groupSize !== applied.groupSize)
  const payload = { leadId: lead, kind, [productKey]: product, classId: selectedClass,
    ...(edit ? {registrationId:edit} : {}),
    ...(!unchanged && (promotionId ? {...selection, selectedPromotionId: promotionId} : applied)) }
  const preview = useSalesQuery(['preview', payload], () => salesApi.preview(payload), step === 3 && validSelection)
  const save = useSalesSave(),
    attempt = useRef({ fingerprint: '', token: '' }),
    view = preview.data ?? {}
  const commit = () => {
    const pricing = object(view.pricing)
    const registration = { ...payload, paymentMethod: method || undefined,
      offerVersion: view.offerVersion, clientStudentId: view.clientStudentId,
      expectedPromotionId: pricing.promotionId, expectedPromotionVersion: pricing.promotionVersion,
      expectedFinalPrice: pricing.finalPrice }
    const fingerprint = JSON.stringify(registration)
    if (fingerprint !== attempt.current.fingerprint)
      attempt.current = { fingerprint, token: crypto.randomUUID() }
    return save.mutate(
      () =>
        edit
          ? salesApi.updateRegistration(edit, { ...registration, version })
          : salesApi.createRegistration(registration, attempt.current.token),
      { onSuccess: () => nav(session ? staffDestination(session, '/sales/registrations') : '/login'), onError: () => { void preview.refetch() } },
    )
  }
  const titles = ['Chọn khách hàng', 'Chọn khóa học', 'Chọn lớp học', 'Đăng ký']
  return (
    <>
      <div
        className="registration-steps"
        role="group"
        aria-label="Các bước đăng ký khóa học"
        style={
          {
            '--tab-index': step,
            '--mobile-column': step % 2,
            '--mobile-row': Math.floor(step / 2),
          } as CSSProperties
        }
      >
        {titles.map((title, i) => (
          <button
            key={title}
            disabled={i >= step}
            aria-current={i === step ? 'step' : undefined}
            onClick={() => setStep(i)}
          >
            <span className="step-number">{i < step ? '✓' : i + 1}</span>
            {title}
          </button>
        ))}
      </div>
      <div key={step} className="tab-panel">
        {feedback(save)}
        {step === 0 && (
          <>
            <div className="wf-bar staff-filter-panel">
              {search('Tìm kiếm khách hàng', q, (value) => { setQ(value); setPage(1) }, { icon: <Search size={16} aria-hidden="true" /> })}
            </div>
            {feedback(leads, products)}
            {table(
              [{ label: 'Họ tên', tone: 'emphasis' }, 'Số điện thoại', 'Email'],
              rows(leads.data).map((r) => {
                const id = keyOf(r, 'leadId')
                return {
                  key: id,
                  cells: [text(r, 'fullName'), text(r, 'phone') || '—', text(r, 'email') || '—'],
                }
              }),
              'Chưa có khách hàng phù hợp.',
              { name: 'registration-lead', label: 'Chọn khách hàng', value: lead, onChange: id => {
                if (lead !== id) choosePromotion('')
                setLead(id)
              } },
            )}
            <Pagination page={page} totalPages={leads.data?.pagination.totalPages ?? 0} onChange={setPage} />
          </>
        )}
        {step === 1 && (
          <>
            <h2>Chọn gói đăng ký &amp; khóa học</h2>
            <div className="wf-bar staff-filter-panel">
              {select(
                'Hình thức đăng ký',
                kind,
                (v) => {
                  setKind(v)
                  chooseProduct('')
                },
                [
                  ['SINGLE', 'Khóa lẻ'],
                  ['COMBO', 'Combo'],
                ],
                '',
              )}
              {select(
                'Các combo',
                combo ? product : '',
                chooseProduct,
                combo ? choices(options, productKey, 'name') : [],
                'Chọn combo',
                !combo,
              )}
              {select(
                'Khóa học',
                combo ? first : product,
                chooseProduct,
                combo
                  ? choices(rows(active.orderedCourses), 'courseId', 'name', 'courseName')
                  : choices(options, productKey, 'name'),
                'Chọn khóa',
                combo,
              )}
              {product && detail.isSuccess && !unchanged && (
                <RegistrationPromotion options={promotions} selected={promotion} value={promotionId}
                  choose={choosePromotion} size={group} setSize={setGroup} voucher={voucher} setVoucher={setVoucher} />
              )}
            </div>
            {feedback(products, detail)}
            {classLocked && first && first !== initial.courseId && (
              <p role="alert">Không thể đổi lớp. Vui lòng chọn gói phù hợp với khóa học hiện tại.</p>
            )}
            {product && (
              <dl className="wf-panel staff-form-panel summary-values">
                <div>
                  <dt>Hình thức đã chọn</dt>
                  <dd>{combo ? 'Combo' : 'Khóa lẻ'}</dd>
                </div>
                <div>
                  <dt>Chi tiết lộ trình</dt>
                  <dd>
                    {combo
                      ? rows(active.orderedCourses)
                          .map((c) => text(c, 'name', 'courseName'))
                          .join(' → ')
                      : text(selected, 'name')}
                  </dd>
                </div>
                <div>
                  <dt>Khóa học xếp lớp ở bước 3</dt>
                  <dd>
                    {combo
                      ? text(rows(active.orderedCourses)[0] ?? {}, 'name', 'courseName')
                      : text(selected, 'name')}
                  </dd>
                </div>
                <div>
                  <dt>{unchanged ? 'Học phí đã chốt' : promotion ? 'Học phí dự kiến' : 'Học phí niêm yết'}</dt>
                  <dd className="flex flex-wrap items-center gap-x-2">
                    {unchanged ? asMoney(initial.tuitionVnd) : promotion ? <>
                      {promotion.finalPrice !== (active.priceVnd ?? active.listedTuitionVnd) &&
                        <del className="text-xs font-medium text-slate-500">{asMoney(active.priceVnd ?? active.listedTuitionVnd)}</del>}
                      <strong className="text-emerald-700">{asMoney(promotion.finalPrice)}</strong>
                    </> : asMoney(active.priceVnd ?? active.listedTuitionVnd)}
                  </dd>
                </div>
              </dl>
            )}
          </>
        )}
        {step === 2 && (
          <>
            {classLocked ? (
              <p role="status">Chỉ được đổi lớp trước ngày khai giảng. Giữ nguyên lớp {text(initial, 'classCode')}.</p>
            ) : (
              <div className="wf-bar staff-filter-panel">
                {select(
                  'Cơ sở',
                  branch,
                  (v) => {
                    setBranch(v)
                    setCls('')
                  },
                  choices(rows(branches.data), 'id', 'name'),
                  'Tất cả',
                )}
                {select(
                  'Lịch học',
                  schedule,
                  (v) => {
                    setSchedule(v)
                    setCls('')
                  },
                  scheduleOptions,
                  'Tất cả',
                )}
              </div>
            )}
            {promotion && <p role="status">Chỉ hiện lớp áp dụng “{promotion.name}”.</p>}
            {promotionId && !validSelection && <p role="alert">Ưu đãi đã thay đổi. Hãy chọn lại ở bước 2.</p>}
            {feedback(classes, branches, slots)}
            {table(
              [
                { label: 'Mã lớp', tone: 'emphasis' },
                'Khóa học',
                { label: 'Lịch học', tone: 'support' },
                'Cơ sở',
                { label: 'Sĩ số', tone: 'support' },
                'Giảng viên',
              ],
              availableClasses.map((r) => {
                const id = keyOf(r, 'classId')
                return {
                  key: id,
                  cells: [
                    text(r, 'classCode', 'code'),
                    text(r, 'courseName', 'course'),
                    text(r, 'scheduleLabel', 'schedule'),
                    text(r, 'branchName', 'branch'),
                    text(r, 'enrolledCount', 'occupancy') + '/' + text(r, 'capacity'),
                    text(r, 'teacherName', 'teacher'),
                  ],
                }
              }),
              'Chưa có lớp phù hợp.',
              classLocked ? undefined : { name: 'registration-class', label: 'Chọn lớp', value: cls, onChange: setCls },
            )}
          </>
        )}
        {step === 3 && (
          <>
            {!unchanged && promotionId && <div className="wf-panel staff-form-panel flex flex-wrap items-center justify-between gap-3">
              {validSelection ? <strong className="text-emerald-800">{promotion?.name}{minimum ? ' · Nhóm ' + group + ' người' : ''}</strong>
                : <span role="alert">Ưu đãi đã thay đổi. Hãy chọn lại ở bước 2.</span>}
              <button type="button" onClick={()=>setStep(1)}>Đổi ưu đãi</button>
            </div>}
            {!unchanged && !promotionId && <form className="wf-panel staff-form-panel" onSubmit={e=>{
              e.preventDefault()
              save.reset()
              if (dirty) setApplied(selection)
              else void preview.refetch()
            }}>
              <h2>Ưu đãi học phí</h2>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="wf-field grow">Mã ưu đãi
                  <input maxLength={48} value={voucher} onChange={e=>setVoucher(e.target.value)}
                    placeholder="Để trống để xét ưu đãi tự động" autoComplete="off"/>
                </label>
                {voucher.trim() && <label className="wf-field">Số người trong nhóm
                  <input type="number" min={1} max={100} value={group} placeholder="1" onChange={e=>setGroup(e.target.value)}/>
                </label>}
                <button type="submit" className="primary staff-action-shine" disabled={preview.isFetching || save.isPending}>
                  {preview.isFetching ? 'Đang tính…' : 'Áp dụng'}
                </button>
                {applied.voucherCode && <button type="button" onClick={()=>{
                  choosePromotion('');save.reset()
                }}>Bỏ mã</button>}
              </div>
              <p className="mt-2 text-xs text-slate-600">Mã nhập thay thế ưu đãi tự động. Để chọn chương trình theo nhóm, quay lại bước 2.</p>
            </form>}
            {dirty ? <p role="status">Bấm “Áp dụng” để cập nhật học phí trước khi ghi danh.</p> : feedback(preview)}
            {!dirty && validSelection && preview.isSuccess && (
              <div className="wf-panel staff-form-panel">
                <h2>Thông tin tổng hợp đăng ký</h2>
                <dl className="summary-values">
                  {[
                    ['Học viên', text(view, 'fullName', 'student')],
                    ['Gmail', text(view, 'email')],
                    ['Tài khoản học viên', text(view, 'clientUsername') || 'Chưa liên kết'],
                    ['Khóa / combo', text(view, 'productName', 'course') || text(selected, 'name')],
                    ['Lớp', text(view, 'classCode', 'class') || cls],
                    ['Lịch học', text(view, 'schedule')],
                    ['Cơ sở', text(view, 'branch')],
                    ['Giảng viên', text(view, 'teacher')],
                    ['Sĩ số', text(view, 'occupancy')],
                    [
                      'Điểm test / Ngưỡng',
                      (text(view, 'entryTestScore') || '—') +
                        ' / ' +
                        (text(view, 'minEntryScore') || '—'),
                    ],
                    [
                      'Cam kết',
                      (
                        { VALID: 'Còn', LOST: 'Mất', UNDETERMINED: 'Chưa xác định' } as Record<
                          string,
                          string
                        >
                      )[text(view, 'commitment')] || text(view, 'commitment'),
                    ],
                    ['Học phí gốc', asMoney(object(view.pricing).originalPrice)],
                    ['Ưu đãi', text(object(view.pricing),'promotionName') || 'Không áp dụng'],
                    ['Số tiền giảm', asMoney(object(view.pricing).discountAmount)],
                    ...(text(object(view.pricing),'giftNote') ? [['Quà tặng',text(object(view.pricing),'giftNote')]] : []),
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v || '—'}</dd>
                    </div>
                  ))}
                </dl>
                <div className="my-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 font-bold text-emerald-800">
                  {view.priceLocked ? 'Học phí đã chốt' : 'Học phí sau ưu đãi'}
                  <strong className="text-xl tabular-nums">{asMoney(view.tuitionVnd)}</strong>
                </div>
                {Number(view.tuitionVnd) > 0 && (
                  <label className="wf-field">Hình thức đóng học phí
                    <select value={method} onChange={(e) => setMethod(e.target.value)}>
                      <option value="">Chờ kế toán xác nhận</option>
                      <option value="BANK">Chuyển khoản</option>
                      <option value="CASH">Tiền mặt</option>
                    </select>
                  </label>
                )}
                {view.clientStudentId ? (
                  <p>Sau khi xác nhận ghi danh, lớp sẽ hiện trong “Khóa học của tôi” của tài khoản trên.</p>
                ) : (
                  <p>Hãy kiểm tra Gmail trước khi ghi danh. Học viên cần đăng ký bằng đúng email này
                    và mở liên kết kích hoạt trong thư để thấy “Khóa học của tôi”.</p>
                )}
                {Array.isArray(view.warnings) &&
                  view.warnings.map((v, i) => (
                    <p key={i} role={view.entryTestScore == null ? 'alert' : undefined}>
                      {typeof v === 'string' ? v : text(object(v), 'message')}
                    </p>
                  ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="wf-actions">
        {step > 0 && <button onClick={() => setStep(step - 1)}>Quay lại</button>}
        {step < 3 ? (
          <button
            className="primary staff-action-shine"
            disabled={(step > 0 && !validSelection) || !(step === 0 ? lead && products.isSuccess && !products.isFetching
              : step === 1 ? first && products.isSuccess && detail.isSuccess && !detail.isFetching && (!classLocked || first === initial.courseId)
              : (classLocked || classes.isSuccess) && availableClasses.some(row => row.classId === selectedClass))}
            onClick={() => {
              setStep(step + 1)
            }}
          >
            Tiếp tục
          </button>
        ) : (
          <button
            className="primary staff-action-shine"
            disabled={!validSelection || dirty || !preview.isSuccess || preview.isFetching || save.isPending || view.entryTestScore == null}
            onClick={commit}
          >
            {edit ? 'Lưu thay đổi' : 'Đăng ký'}
          </button>
        )}
      </div>
    </>
  )
}
