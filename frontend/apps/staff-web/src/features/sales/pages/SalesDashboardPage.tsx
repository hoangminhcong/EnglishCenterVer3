import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import {
  localWorkflow,
  rows,
  object,
  text,
  keyOf,
  routeId,
  useResource,
  useSave,
  type Row,
} from '@/services/api/workflow'
import { tabs, table, dialog, field, formActions, values, feedback } from '@/shared/workflow'
export function SalesDashboardPage() {
  const { can } = useStaffAuth()
  const [bucket, setBucket] = useState('MINE'),
    [item, setItem] = useState<Row | null>(null)
  const list = useResource('/staff/sales/leads', { bucket }),
    stats = useResource('/staff/sales/dashboard'),
    save = useSave()
  const mine = bucket === 'MINE',
    totals = object(stats.data)
  const close = () => setItem(null)
  function submit(e: React.FormEvent<HTMLFormElement>) {
    const f = values(e),
      payload = { ...f, entryTestScore: f.entryTestScore === '' ? null : Number(f.entryTestScore) }
    const id = keyOf(item ?? {}, 'leadId')
    save.mutate(
      async () => {
        const match = object(
          await localWorkflow.get('/staff/sales/leads/duplicates', {
            email: f.email,
            phone: f.phone,
            excludeLeadId: id,
          }),
        )
        if (match.emailMatch) throw new Error('Gmail đã gắn với hồ sơ khách hàng khác.')
        return id
          ? localWorkflow.patch('/staff/sales/leads/' + routeId(id), { ...payload, version: item?.version })
          : localWorkflow.post('/staff/sales/leads', payload)
      },
      { onSuccess: close },
    )
  }
  return (
    <section className="wf">
      <h1>Khách hàng</h1>
      <div className="wf-grid">
        {[
          ['customersInMonth', 'Khách hàng trong tháng'],
          ['registeredCustomers', 'Khách hàng đã đăng ký'],
          ['conversionRate', 'Tỷ lệ chuyển đổi'],
        ].map(([k, l]) => (
          <div className="wf-stat" key={k}>
            {l}
            <strong>
              {text(totals, k) || '—'}
              {k === 'conversionRate' ? '%' : ''}
            </strong>
          </div>
        ))}
      </div>

      {tabs(
        [
          ['WEB_UNASSIGNED', 'Khách hàng từ web'],
          ['MINE', 'Khách hàng của tôi'],
        ],
        bucket,
        setBucket,
      )}
      <div key={bucket} className="tab-panel">
        {mine && (
          <div className="wf-section-head">
            <h2>Khách hàng của tôi</h2>
            {can('sales.leads.create') && (
              <button
                className="primary"
                onClick={() => {
                  save.reset()
                  setItem({})
                }}
              >
                + Tạo học viên
              </button>
            )}
          </div>
        )}
        {feedback(list, stats, ...(item ? [] : [save]))}
        {table(
          mine
            ? [
                'Họ tên',
                'Số điện thoại',
                'Facebook',
                'Trường',
                'Gmail',
                'Trình độ',
                'Mục tiêu',
                'Kiểm tra đầu vào',
                'Thao tác',
              ]
            : [
                'Họ tên',
                'Số điện thoại',
                'Facebook',
                'Trường',
                'Mục đích học TOEIC',
                'Trình độ',
                'Mục tiêu',
                'Lộ trình quan tâm',
                'Thời gian tư vấn',
                'Thao tác',
              ],
          rows(list.data).map((r) => {
            const id = keyOf(r, 'leadId'),
              url = text(r, 'facebookUrl')
            return {
              key: id,
              cells: [
                text(r, 'fullName'),
                text(r, 'phone'),
                /^https?:\/\//i.test(url) ? (
                  <a href={url} target="_blank" rel="noreferrer">
                    Facebook
                  </a>
                ) : (
                  '—'
                ),
                text(r, 'school'),
                text(r, mine ? 'email' : 'purpose'),
                text(r, 'currentLevel'),
                text(r, 'target'),
                ...(mine
                  ? [text(r, 'entryTestScore') || '—']
                  : [
                      text(r, 'interestedCourse', 'route', 'interest'),
                      text(r, 'preferredContactTime'),
                    ]),
                mine ? (
                  <button
                    disabled={!can('sales.leads.update') || save.isPending}
                    onClick={() =>
                      save.mutate(() => localWorkflow.get('/staff/sales/leads/' + routeId(id)), {
                        onSuccess: (response) => setItem({ ...r, ...object(response) }),
                      })
                    }
                  >
                    Sửa
                  </button>
                ) : (
                  <button
                    disabled={save.isPending}
                    onClick={() =>
                      save.mutate(() => localWorkflow.post('/staff/sales/leads/' + routeId(id) + '/claim'))
                    }
                  >
                    Tư vấn
                  </button>
                ),
              ],
            }
          }),
        )}
      </div>
      {item &&
        dialog(
          keyOf(item, 'leadId') ? 'Sửa thông tin học viên' : 'Tạo học viên',
          close,
          <form onSubmit={submit}>
            <div className="wf-grid">
              {field('Họ tên', 'fullName', item.fullName, 'text', true)}
              {field('SĐT', 'phone', item.phone, 'tel')}
              {field('Link Facebook', 'facebookUrl', item.facebookUrl, 'url')}
              {field('Trường', 'school', item.school)}
              {field('Gmail', 'email', item.email, 'email', true)}
              {field('Trình độ hiện tại', 'currentLevel', item.currentLevel)}
              {field('Mục tiêu', 'target', item.target)}
              {field('Điểm test đầu vào', 'entryTestScore', item.entryTestScore, 'number', false, {
                min: 0,
                max: 990,
              })}
            </div>
            {feedback(save)}
            {formActions(close, save.isPending)}
          </form>,
        )}
    </section>
  )
}
