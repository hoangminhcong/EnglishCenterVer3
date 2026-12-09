import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { localWorkflow, useResource, useSave, rows, text, keyOf, routeId } from '@/services/api/workflow'
import {
  tabs,
  table,
  choices,
  select,
  field,
  dialog,
  formSelect,
  formActions,
  values,
  feedback,
} from '@/shared/workflow'
export function AcademicClassesPage() {
  const { can } = useStaffAuth()
  const base = '/staff/academic/classes',
    [tab, setTab] = useState('CLASSES'),
    [month, setMonth] = useState(''),
    [year, setYear] = useState(''),
    [branch, setBranch] = useState(''),
    [open, setOpen] = useState(false)
  const query = useResource(base, { tab, month, year, branchId: branch }),
    branches = useResource('/public/branches'),
    courses = useResource('/staff/courses', { context: 'CLASS_CREATE' }, open),
    refs = useResource('/public/schedules/references', {}, open),
    save = useSave(),
    approval = tab === 'APPROVAL'
  const shifts = choices(rows(refs.data, 'schedules'), 'scheduleId', 'label', 'name')
  return (
    <ThemedSection as="section" theme="indigo" className="wf academic-page">
      <PageHeader
        title="Quản lý lớp học"
        actions={!approval && can('classes.create') && (
          <button
            type="button"
            className="primary staff-action-shine"
            onClick={() => {
              save.reset()
              setOpen(true)
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Tạo lớp học mới
          </button>
        )}
      />
      {tabs(
        [
          ['CLASSES', 'Danh sách lớp'],
          ['APPROVAL', 'Duyệt lớp'],
        ],
        tab,
        setTab,
        'Nhóm lớp học',
      )}
      <div key={tab} className="tab-panel">
        <div className="wf-bar staff-filter-panel">
          {select(
            'Tháng',
            month,
            setMonth,
            Array.from({ length: 12 }, (_, i) => [String(i + 1), 'Tháng ' + (i + 1)]),
            'Tất cả tháng',
          )}
          {select(
            'Năm',
            year,
            setYear,
            Array.from({ length: 9 }, (_, i) => {
              const y = String(new Date().getFullYear() - 4 + i)
              return [y, y]
            }),
            'Tất cả năm',
          )}
          {select('Cơ sở', branch, setBranch, choices(rows(branches.data), 'id', 'name'), 'Tất cả cơ sở')}
        </div>
        {feedback(query, branches, save)}
        {table(
          [
            { label: 'Tên khóa học', tone: 'emphasis' },
            { label: 'Mã lớp', tone: 'emphasis' },
            'Cơ sở',
            { label: 'Ngày khai giảng', tone: 'support' },
            { label: 'Lịch học', tone: 'support' },
            'Giảng viên',
            ...(approval ? ['Duyệt'] : []),
          ],
          rows(query.data).map((r) => {
            const id = keyOf(r, 'classId')
            return {
              key: id + text(r, 'applicationId'),
              cells: [
                text(r, 'courseName', 'course'),
                text(r, 'code', 'classCode'),
                text(r, 'branch'),
                text(r, 'startDate', 'startsOn'),
                text(r, 'schedule'),
                text(r, 'teacher', 'teacherName'),
                ...(approval
                  ? [
                      <button
                        key="approve"
                        type="button"
                        className="section-row-action"
                        disabled={!can('classes.update') || !r.canApprove || save.isPending}
                        onClick={() =>
                          save.mutate(() =>
                            localWorkflow.post(base + '/' + routeId(id) + '/approve', {
                              version: r.version,
                              applicationId: r.applicationId,
                            }),
                          )
                        }
                      >
                        {r.approvalStatus === 'APPROVED' ? 'Đã duyệt' : 'Duyệt'}
                      </button>,
                    ]
                  : []),
              ],
            }
          }),
          approval ? 'Chưa có lớp cần duyệt theo bộ lọc này.' : 'Chưa có lớp phù hợp với bộ lọc.',
        )}
      </div>
      {open &&
        dialog(
          'Tạo lớp học mới',
          () => setOpen(false),
          <form
            onSubmit={(e) => {
              const f = values(e)
              save.mutate(() => localWorkflow.post(base, f), { onSuccess: () => setOpen(false) })
            }}
          >
            <div className="wf-grid">
              {formSelect('Khóa học', 'courseId', choices(rows(courses.data), 'courseId', 'name'))}
              {formSelect('Cơ sở', 'branchId', choices(rows(branches.data), 'id', 'name'))}
              {formSelect(
                'Lịch học',
                'scheduleId',
                shifts.length
                  ? shifts
                  : [
                      ['246-18', 'Thứ 2–4–6 · 18h'],
                      ['246-20', 'Thứ 2–4–6 · 20h'],
                      ['357-18', 'Thứ 3–5–7 · 18h'],
                      ['357-20', 'Thứ 3–5–7 · 20h'],
                    ],
              )}
              {field('Ngày khai giảng', 'startDate', '', 'date', true)}
            </div>
            {feedback(courses, refs, save)}
            {formActions(() => setOpen(false), save.isPending, 'Tạo lớp')}
          </form>,
        )}
    </ThemedSection>
  )
}
