import { useCurrentTime } from '@/shared/time/useCurrentTime'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  localWorkflow,
  useResource,
  useSave,
  rows,
  text,
  keyOf,
  routeId,
  type Row,
} from '@/services/api/workflow'
import { table, feedback, dialog, select, choice, formActions } from '@/shared/workflow'
export function SalesRegistrationsListPage() {
  const { todayYmdVn } = useCurrentTime()
  const today = new Date(todayYmdVn + 'T12:00:00'),
    [month, setMonth] = useState(today.getMonth() + 1),
    [year, setYear] = useState(today.getFullYear()),
    [target, setTarget] = useState<Row | null>(null)
  const list = useResource('/staff/sales/registrations', { month, year }),
    save = useSave()
  return (
    <section className="wf">
      <h1>Danh sách đăng ký</h1>
      <div className="wf-bar">
        {select(
          'Tháng',
          String(month),
          (v) => setMonth(Number(v)),
          Array.from({ length: 12 }, (_, i) => [String(i + 1), 'Tháng ' + (i + 1)]),
          '',
        )}
        {select(
          'Năm',
          String(year),
          (v) => setYear(Number(v)),
          choice(Array.from({ length: 9 }, (_, i) => String(today.getFullYear() - 4 + i))),
          '',
        )}
      </div>
      {feedback(list)}
      {table(
        [
          'Tên khách hàng',
          'Gmail',
          'Mã lớp',
          'Khóa học',
          'Lịch học',
          'Cơ sở',
          'Sĩ số',
          'Giảng viên',
          'Cam kết',
          'Thao tác',
        ],
        rows(list.data).map((r) => {
          const id = keyOf(r, 'registrationId')
          return {
            key: id,
            cells: [
              text(r, 'fullName', 'student'),
              text(r, 'email'),
              text(r, 'classCode', 'class'),
              text(r, 'courseName', 'productName', 'course'),
              text(r, 'schedule'),
              text(r, 'branch'),
              text(r, 'occupancy', 'enrolledCount'),
              text(r, 'teacher'),
              { VALID: 'Còn', LOST: 'Mất', UNDETERMINED: 'Chưa xác định' }[text(r, 'commitment')] ??
                text(r, 'commitment'),
              <div key="actions" className="wf-buttons">
                <Link to={'/sales/registrations/new?edit=' + routeId(id)}>Sửa</Link>
                <button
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
      {target &&
        dialog(
          'Hủy đăng ký',
          () => setTarget(null),
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate(
                () =>
                  localWorkflow.post(
                    '/staff/sales/registrations/' +
                      routeId(keyOf(target, 'registrationId')) +
                      '/status',
                    { toStatus: 'CANCELLED', version: target.version },
                  ),
                { onSuccess: () => setTarget(null) },
              )
            }}
          >
            <p>Hủy đăng ký của {text(target, 'fullName', 'student')}?</p>
            {feedback(save)}
            {formActions(() => setTarget(null), save.isPending, 'Xác nhận hủy')}
          </form>,
        )}
    </section>
  )
}
