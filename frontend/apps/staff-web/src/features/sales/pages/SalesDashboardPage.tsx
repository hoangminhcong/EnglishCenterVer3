import { useSearchParams } from 'react-router-dom'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { AdminKpiCard, AnimatedNumber } from '@/components/ui/AdminMotionKit'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useState } from 'react'
import { Pagination } from '@english-center/ui'
import { useMutation } from '@tanstack/react-query'
import { salesApi } from '../services/salesApi'
import { useSalesLeads, useSalesQuery, useSalesSave } from '../hooks/useSalesCrm'
import {
  rows,
  object,
  text,
  keyOf,
  type Row,
} from '@/services/api/workflowData'
import { search, tabs, table, dialog, field, formActions, values, feedback } from '@/shared/workflow'

const customerMetrics = [
  { key: 'customersInMonth', label: 'Khách hàng trong tháng', accent: 'sky', suffix: '' },
  { key: 'registeredCustomers', label: 'Khách hàng đã đăng ký', accent: 'indigo', suffix: '' },
  { key: 'conversionRate', label: 'Tỷ lệ chuyển đổi', accent: 'emerald', suffix: '%' },
] as const

export function SalesDashboardPage() {
  const { can } = useStaffAuth()
  const [params, setParams] = useSearchParams()
  const canViewLeads = can('sales.leads.view')
  const bucket = canViewLeads && params.get('bucket') === 'WEB_UNASSIGNED' ? 'WEB_UNASSIGNED' : 'MINE'
  const setBucket = (next: string) => setParams({ bucket: next }, { replace: true })
  const [item, setItem] = useState<Row | null>(null),
    [page, setPage] = useState(1),
    [q, setQ] = useState('')
  const list = useSalesLeads(bucket, q, page, canViewLeads),
    stats = useSalesQuery(['dashboard'], salesApi.dashboard, can('sales.dashboard.view')),
    save = useSalesSave()
  const detail = useMutation({ mutationFn: salesApi.lead, onSuccess: setItem })
  const mine = bucket === 'MINE',
    totals = object(stats.data)
  const close = () => setItem(null)
  function submit(e: React.FormEvent<HTMLFormElement>) {
    const f = values(e),
      payload = { ...f, entryTestScore: f.entryTestScore === '' ? null : Number(f.entryTestScore) }
    const id = keyOf(item ?? {}, 'leadId')
    save.mutate(
      async () => {
        const match = await salesApi.duplicates({ email: f.email, phone: f.phone, excludeLeadId: id })
        if (match.emailMatch) throw new Error('Gmail đã gắn với hồ sơ khách hàng khác.')
        return id
          ? salesApi.updateLead(id, { ...payload, version: item?.version })
          : salesApi.createLead(payload)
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

      {canViewLeads && tabs(
        [
          ['WEB_UNASSIGNED', 'Khách hàng tiềm năng từ web'],
          ['MINE', 'Khách hàng của tôi'],
        ],
        bucket,
        (next) => {
          setBucket(next)
          setQ('')
          setPage(1)
          save.reset()
          detail.reset()
        },
        'Nhóm khách hàng',
      )}
      {canViewLeads && <div key={bucket} className="tab-panel">
        <div className="wf-bar staff-filter-panel">
          {search('Tìm kiếm khách hàng', q, (value) => { setQ(value); setPage(1) }, {
            placeholder: 'Họ tên, số điện thoại hoặc email',
          })}
        </div>
        {feedback(list, stats, detail, ...(item ? [] : [save]))}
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
                text(r, 'schoolOrWork', 'school'),
                text(r, mine ? 'email' : 'purpose'),
                text(r, 'currentLevel'),
                text(r, 'targetScoreText', 'target'),
                ...(mine
                  ? [text(r, 'entryTestScore') || '—']
                  : [
                      text(r, 'interestedCourseLabel', 'interestedCourse', 'route', 'interest'),
                      text(r, 'preferredContactTime'),
                    ]),
                mine ? (
                  <button
                    className="section-row-action"
                    disabled={!can('sales.leads.update') || save.isPending || detail.isPending}
                    onClick={() => {
                      save.reset()
                      detail.mutate(id)
                    }}
                  >
                    Sửa
                  </button>
                ) : (
                  <button
                    className="section-row-action"
                    disabled={!can('sales.leads.update') || save.isPending}
                    onClick={() => save.mutate(() => salesApi.claim(id), {
                      onSuccess: claimed => {
                        setBucket('MINE')
                        setQ('')
                        setPage(1)
                        setItem(object(claimed))
                      },
                      onError: () => { void list.refetch() },
                    })}
                  >
                    Tư vấn
                  </button>
                ),
              ],
            }
          }),
        )}
        <Pagination page={page} totalPages={list.data?.pagination.totalPages ?? 0} onChange={setPage} />
      </div>}
      {item &&
        dialog(
          keyOf(item, 'leadId') ? 'Sửa thông tin khách hàng' : 'Thêm khách hàng',
          close,
          <form onSubmit={submit}>
            <div className="wf-grid">
              {field('Họ tên', 'fullName', item.fullName, 'text', true)}
              {field('SĐT', 'phone', item.phone, 'tel')}
              {field('Link Facebook', 'facebookUrl', item.facebookUrl, 'url')}
              {field('Trường', 'schoolOrWork', item.schoolOrWork ?? item.school)}
              {field('Gmail', 'email', item.email, 'email', true)}
              {field('Trình độ hiện tại', 'currentLevel', item.currentLevel)}
              {field('Mục tiêu', 'targetScoreText', item.targetScoreText ?? item.target)}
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
