import { useState, useRef, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import {
  localWorkflow,
  useResource,
  useSave,
  rows,
  text,
  object,
  keyOf,
  routeId,
  asMoney,
  type Row,
} from '@/services/api/workflow'
import { search, select, choices, table, feedback } from '@/shared/workflow'
export function SalesNewRegistrationPage() {
  const [params] = useSearchParams()
  const edit = params.get('edit') ?? ''
  const current = useResource('/staff/sales/registrations/' + routeId(edit), {}, !!edit)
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
  const [version] = useState(initial.version)
  const snapshot = object(initial.productSnapshot)
  const [step, setStep] = useState(0),
    [q, setQ] = useState(''),
    [lead, setLead] = useState(text(initial, 'leadId')),
    [kind, setKind] = useState(text(initial, 'kind') || text(snapshot, 'kind') || 'SINGLE'),
    [product, setProduct] = useState(text(initial, 'comboId', 'courseId') || text(snapshot, 'comboId', 'courseId')),
    [cls, setCls] = useState(text(initial, 'classId')),
    [branch, setBranch] = useState(''),
    [schedule, setSchedule] = useState('')
  const leads = useResource('/staff/sales/leads', { bucket: 'MINE', q }, step === 0),
    products = useResource('/registration-options', { kind }, step >= 1)
  const options = rows(products.data, 'products'),
    combo = kind === 'COMBO',
    productKey = combo ? 'comboId' : 'courseId',
    selected = options.find((r) => keyOf(r, productKey) === product) ?? {}
  const detail = useResource(
    '/registration-options',
    { kind, [productKey]: product },
    !!product && step > 0,
  )
  const active = { ...selected, ...object(detail.data) },
    first = combo
      ? text(active, 'firstCourseId') || keyOf(rows(active.orderedCourses)[0] ?? {}, 'courseId')
      : product
  const branches = useResource('/public/branches', {}, step === 2),
    classes = useResource(
      '/staff/training/center-classes',
      { courseId: first, branchId: branch, scheduleId: schedule, availableOnly: true },
      step === 2 && !!first,
    )
  const payload = { leadId: lead, kind, [productKey]: product, classId: cls }
  const preview = useQuery({
    queryKey: ['registration-preview', payload],
    queryFn: () => localWorkflow.post<Row>('/staff/sales/registrations/preview', payload),
    enabled: step === 3,
    staleTime: 0,
  })
  const save = useSave(),
    attempt = useRef({ fingerprint: '', token: '' }),
    view = preview.data ?? {}
  const commit = () => {
    const registration = { ...payload, offerVersion: view.offerVersion, clientStudentId: view.clientStudentId }
    const fingerprint = JSON.stringify(registration)
    if (fingerprint !== attempt.current.fingerprint)
      attempt.current = { fingerprint, token: crypto.randomUUID() }
    return save.mutate(
      () =>
        edit
          ? localWorkflow.put('/staff/sales/registrations/' + routeId(edit), {
              ...registration,
              version,
            })
          : localWorkflow.post(
              '/staff/sales/registrations',
              registration,
              { 'Idempotency-Key': attempt.current.token },
            ),
      { onSuccess: () => nav('/sales/registrations') },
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
              {search('Tìm kiếm khách hàng', q, setQ, { icon: <Search size={16} aria-hidden="true" /> })}
            </div>
            {feedback(leads)}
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
              { name: 'registration-lead', label: 'Chọn khách hàng', value: lead, onChange: setLead },
            )}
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
                  setProduct('')
                  setCls('')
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
                (v) => {
                  setProduct(v)
                  setCls('')
                },
                combo ? choices(options, productKey, 'name') : [],
                'Chọn combo',
                !combo,
              )}
              {select(
                'Khóa học',
                combo ? first : product,
                (v) => {
                  setProduct(v)
                  setCls('')
                },
                combo
                  ? choices(rows(active.orderedCourses), 'courseId', 'name', 'courseName')
                  : choices(options, productKey, 'name'),
                'Chọn khóa',
                combo,
              )}
            </div>
            {feedback(products, detail)}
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
                  <dt>Học phí</dt>
                  <dd>{asMoney(active.priceVnd ?? active.listedTuitionVnd)}</dd>
                </div>
              </dl>
            )}
          </>
        )}
        {step === 2 && (
          <>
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
                [
                  ['246', 'Thứ 2 – 4 – 6'],
                  ['357', 'Thứ 3 – 5 – 7'],
                  ['18:00', '18h'],
                  ['20:00', '20h'],
                ],
                'Tất cả',
              )}
            </div>
            {feedback(classes, branches)}
            {table(
              [
                { label: 'Mã lớp', tone: 'emphasis' },
                'Khóa học',
                { label: 'Lịch học', tone: 'support' },
                'Cơ sở',
                { label: 'Sĩ số', tone: 'support' },
                'Giảng viên',
              ],
              rows(classes.data).map((r) => {
                const id = keyOf(r, 'classId')
                return {
                  key: id,
                  cells: [
                    text(r, 'code'),
                    text(r, 'course', 'courseName'),
                    text(r, 'schedule'),
                    text(r, 'branch'),
                    text(r, 'enrolledCount') + '/' + text(r, 'capacity'),
                    text(r, 'teacher'),
                  ],
                }
              }),
              'Chưa có lớp phù hợp.',
              { name: 'registration-class', label: 'Chọn lớp', value: cls, onChange: setCls },
            )}
          </>
        )}
        {step === 3 && (
          <>
            {feedback(preview)}
            {preview.data && (
              <div className="wf-panel staff-form-panel">
                <h2>Thông tin tổng hợp đăng ký</h2>
                <dl className="summary-values">
                  {[
                    ['Học viên', text(view, 'student', 'fullName')],
                    ['Gmail', text(view, 'email')],
                    ['Tài khoản học viên', text(view, 'clientUsername') || 'Chưa liên kết'],
                    ['Khóa / combo', text(view, 'productName', 'course') || text(selected, 'name')],
                    ['Lớp', text(view, 'class', 'classCode') || cls],
                    ['Lịch học', text(view, 'schedule') || text(object(view.class), 'schedule')],
                    ['Cơ sở', text(view, 'branch') || text(object(view.class), 'branch')],
                    ['Giảng viên', text(view, 'teacher') || text(object(view.class), 'teacher')],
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
                    ['Học phí', asMoney(view.tuitionVnd)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v || '—'}</dd>
                    </div>
                  ))}
                </dl>
                {!view.clientStudentId && (
                  <p>Để mở “Khóa học của tôi”, hãy kiểm tra số điện thoại và email của học viên.
                    Nếu form chưa có email, hệ thống đối chiếu thêm họ tên. Bạn có thể sửa đăng ký sau khi học viên tạo tài khoản.</p>
                )}
                {Array.isArray(view.warnings) &&
                  view.warnings.map((v, i) => (
                    <p key={i}>{typeof v === 'string' ? v : text(object(v), 'message')}</p>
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
            disabled={!(step === 0 ? lead : step === 1 ? first : cls)}
            onClick={() => {
              setStep(step + 1)
            }}
          >
            Tiếp tục
          </button>
        ) : (
          <button
            className="primary staff-action-shine"
            disabled={!preview.data || preview.isFetching || save.isPending}
            onClick={commit}
          >
            Đăng ký
          </button>
        )}
      </div>
    </>
  )
}
