import { useCurrentTime } from '@/shared/time/useCurrentTime'
import { useState } from 'react'
import { Pagination } from '@english-center/ui'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useSalesQuery, useSalesSave } from '../hooks/useSalesCrm'
import { salesApi } from '../services/salesApi'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import {
  rows,
  text,
  keyOf,
  routeId,
  type Row,
} from '@/services/api/workflowData'
import { table, feedback, dialog, select, choice, formActions } from '@/shared/workflow'
export function SalesRegistrationsListPage() {
  const { can } = useStaffAuth()
  const { todayYmdVn } = useCurrentTime()
  const today = new Date(todayYmdVn + 'T12:00:00'),
    [month, setMonth] = useState(today.getMonth() + 1),
    [year, setYear] = useState(today.getFullYear()),
    [page, setPage] = useState(1),
    [target, setTarget] = useState<Row | null>(null)
  const list = useSalesQuery(['registrations', month, year, page],
    () => salesApi.registrations({ month, year, page }))
  const save = useSalesSave()
  const registrations = rows(list.data)

  return (
    <ThemedSection as="section" theme="amber" className="wf sales-page">
      <PageHeader
        title="Danh sách đăng ký"
        badge={list.isSuccess && <span className="count-badge section-count">{list.data.total} đăng ký</span>}
      />
      <div className="wf-bar staff-filter-panel">
        {select(
          'Tháng',
          String(month),
          (v) => { setMonth(Number(v)); setPage(1) },
          Array.from({ length: 12 }, (_, i) => [String(i + 1), 'Tháng ' + (i + 1)]),
          '',
        )}
        {select(
          'Năm',
          String(year),
          (v) => { setYear(Number(v)); setPage(1) },
          choice(Array.from({ length: 9 }, (_, i) => String(today.getFullYear() - 4 + i))),
          '',
        )}
      </div>
      {feedback(list)}
      {table(
        [
          { label: 'Tên khách hàng', tone: 'emphasis' },
          'Gmail',
          { label: 'Mã lớp', tone: 'emphasis' },
          'Khóa học',
          'Lịch học',
          'Cơ sở',
          { label: 'Sĩ số', tone: 'support' },
          'Giảng viên',
          { label: 'Cam kết', tone: 'status' },
          'Học phí',
          'Thao tác',
        ],
        registrations.map((r) => {
          const id = keyOf(r, 'registrationId')
          return {
            key: id,
            cells: [
              text(r, 'fullName', 'student'),
              text(r, 'email'),
              text(r, 'classCode', 'class'),
              text(r, 'productName', 'courseName'),
              text(r, 'scheduleLabel', 'schedule'),
              text(r, 'branchName', 'branch'),
              text(r, 'occupancy') + '/' + text(r, 'capacity'),
              text(r, 'teacherName', 'teacher'),
              { VALID: 'Còn', LOST: 'Mất', UNDETERMINED: 'Chưa xác định' }[text(r, 'commitment', 'commitmentStatus')] ??
                text(r, 'commitment', 'commitmentStatus'),
              r.paymentApproved ? 'Đã duyệt' : Number(r.tuitionVnd) > 0 ? 'Chờ duyệt' : 'Miễn phí',
              !r.paymentApproved && can('sales.registrations.update') && <div key="actions" className="wf-buttons sales-row-actions">
                {can('sales.registrations.create') && <Link className="wf-link section-row-action" to={'/sales/registrations/new?edit=' + routeId(id)}>Sửa</Link>}
                <button
                  type="button"
                  data-action-variant="danger"
                  onClick={() => {
                    save.reset()
                    setTarget(r)
                  }}
                >
                  Xóa
                </button>
              </div>,
            ],
          }
        }),
      )}
      <Pagination page={page} totalPages={list.data?.pagination.totalPages ?? 0} onChange={setPage} />
      {target &&
        dialog(
          'Hủy đăng ký',
          () => setTarget(null),
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate(
                () => salesApi.cancel(keyOf(target, 'registrationId'), target.version),
                { onSuccess: () => {
                  setTarget(null)
                  if (page > 1 && registrations.length === 1) setPage(page - 1)
                } },
              )
            }}
          >
            <p>Hủy đăng ký của {text(target, 'fullName', 'student')}?</p>
            {feedback(save)}
            {formActions(() => setTarget(null), save.isPending, 'Xác nhận hủy')}
          </form>,
        )}
    </ThemedSection>
  )
}
