import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { AdminKpiCard, AnimatedNumber } from '@/components/ui/AdminMotionKit'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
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

const customerMetrics = [
  { key: 'customersInMonth', label: 'Khách hàng trong tháng', accent: 'sky', suffix: '' },
  { key: 'registeredCustomers', label: 'Khách hàng đã đăng ký', accent: 'indigo', suffix: '' },
  { key: 'conversionRate', label: 'Tỷ lệ chuyển đổi', accent: 'emerald', suffix: '%' },
] as const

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
    <ThemedSection as="section" theme="ocean" className="wf sales-page">
      <PageHeader
        title="Khách hàng"
        actions={mine && can('sales.leads.create') && (
          <button
            type="button"
            className="primary staff-action-shine"
            onClick={() => {
              save.reset()
              setItem({})
            }}
          >
            + Thêm khách hàng
          </button>
        )}
      />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3" aria-busy={stats.isLoading}>
        {customerMetrics.map(({ key, label, accent, suffix }) => {
          const rawValue = text(totals, key)
          const value = Number(rawValue)
          return (
            <AdminKpiCard
              key={key}
              label={label}
              accentColor={accent}
              valueNode={rawValue && Number.isFinite(value) ? <AnimatedNumber value={value} suffix={suffix} /> : '—'}
            />
          )
        })}
      </div>

      {tabs(
        [
          ['WEB_UNASSIGNED', 'Khách hàng tiềm năng từ web'],
          ['MINE', 'Khách hàng của tôi'],
        ],
        bucket,
        setBucket,
        'Nhóm khách hàng',
      )}
      <div key={bucket} className="tab-panel">
        {feedback(list, stats, ...(item ? [] : [save]))}
        {table(
          mine
            ? [
                { label: 'Họ tên', tone: 'emphasis' },
                { label: 'Số điện thoại', tone: 'emphasis' },
                'Facebook',
                'Trường',
                'Gmail',
                'Trình độ',
                'Mục tiêu',
                { label: 'Kiểm tra đầu vào', tone: 'support' },
                'Thao tác',
              ]
            : [
                { label: 'Họ tên', tone: 'emphasis' },
                { label: 'Số điện thoại', tone: 'emphasis' },
                'Facebook',
                'Trường',
                'Mục đích học TOEIC',
                'Trình độ',
                'Mục tiêu',
                'Lộ trình quan tâm',
                { label: 'Thời gian tư vấn', tone: 'support' },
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
                    className="section-row-action"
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
                    className="section-row-action"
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
          keyOf(item, 'leadId') ? 'Sửa thông tin khách hàng' : 'Thêm khách hàng',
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
    </ThemedSection>
  )
}
