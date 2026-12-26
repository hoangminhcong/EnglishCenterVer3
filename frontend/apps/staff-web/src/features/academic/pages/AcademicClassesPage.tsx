import { useAcademicCourses } from '@/features/courses/hooks/useAcademicCourses'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery, useTrainingSave } from '@/features/training/hooks/useTraining'
import { rows } from '@/services/api/workflowData'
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
const approvalLabels = { PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối' }

export function AcademicClassesPage() {
  const { can } = useStaffAuth()
  const [tab, setTab] = useState('CLASSES'),
    [month, setMonth] = useState(''),
    [year, setYear] = useState(''),
    [branch, setBranch] = useState(''),
    [open, setOpen] = useState(false)
  const params = { tab, month: month || undefined, year: year || undefined, branchId: branch || undefined }
  const query = useTrainingQuery(['classes', params], () => trainingApi.academicClasses(params)),
    branches = useTrainingQuery(['branches'], trainingApi.branches),
    courses = useAcademicCourses('CLASS_CREATE', open),
    refs = useTrainingQuery(['slots'], trainingApi.slots, open),
    save = useTrainingSave(),
    approval = tab === 'APPROVAL'
  const shifts = choices(rows(refs.data), 'scheduleId', 'label')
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
            ...(approval ? ['Duyệt'] : ['Sĩ số', 'Trạng thái']),
          ],
          (query.data ?? []).flatMap((r) => {
            const applicationId = r.applicationId
            if (approval && (!applicationId || !r.teacherId || r.requestStatus !== 'PENDING')) return []
            return {
              key: r.classId + (r.applicationId ?? ''),
              cells: [
                r.courseName,
                r.classCode,
                r.branchName,
                r.startDate,
                r.scheduleLabel,
                r.teacherName || 'Chưa phân công',
                ...(approval
                  ? [
                      <button
                        key="approve"
                        type="button"
                        className="section-row-action"
                        disabled={!can('classes.update') || !r.canApprove || save.isPending}
                        onClick={() => {
                          if (applicationId) save.mutate(() => trainingApi.approve(r.classId, r.version, applicationId))
                        }}
                      >
                        Duyệt đơn
                      </button>,
                    ]
                  : [r.enrolledCount + '/' + r.capacity, approvalLabels[r.approvalStatus]]),
              ],
            }
          }),
          approval ? 'Chưa có đơn nhận dạy nào chờ duyệt theo bộ lọc này.' : 'Chưa có lớp phù hợp với bộ lọc.',
        )}
      </div>
      {open &&
        dialog(
          'Tạo lớp học mới',
          () => setOpen(false),
          <form
            onSubmit={(e) => {
              const f = values(e)
              save.mutate(() => trainingApi.createClass({ ...f, capacity: Number(f.capacity) }), {
                onSuccess: () => {
                  setOpen(false)
                  setMonth('')
                  setYear('')
                  setBranch('')
                },
              })
            }}
          >
            <div className="wf-grid">
              {formSelect('Khóa học', 'courseId', choices(rows(courses.data), 'id', 'name'))}
              {formSelect('Cơ sở', 'branchId', choices(rows(branches.data), 'id', 'name'))}
              {formSelect('Lịch học', 'scheduleId', shifts)}
              {field('Ngày khai giảng', 'startDate', '', 'date', true)}
              {field('Phòng học', 'roomLabel', '', 'text', false, { maxLength: 80 })}
              {field('Sĩ số tối đa', 'capacity', 18, 'number', true, { min: 1 })}
            </div>
            {feedback(courses, branches, refs, save)}
            {refs.isSuccess && !shifts.length && <p role="status">Chưa có ca học đang hoạt động.</p>}
            {courses.isSuccess && !courses.data.length && <p role="status">Chưa có khóa học đang hoạt động.</p>}
            {branches.isSuccess && !branches.data.length && <p role="status">Chưa có cơ sở đang hoạt động.</p>}
            {formActions(
              () => setOpen(false),
              save.isPending || !shifts.length || !branches.data?.length || !courses.data?.length,
              'Tạo lớp',
            )}
          </form>,
        )}
    </ThemedSection>
  )
}
