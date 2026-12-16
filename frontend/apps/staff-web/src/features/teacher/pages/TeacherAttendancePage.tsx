import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { CalendarDays, Save } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery, useTrainingSave } from '@/features/training/hooks/useTraining'
import { rows, keyOf, text } from '@/services/api/workflowData'
import { feedback, table, select } from '@/shared/workflow'
import { localDate, useClassPicker } from '../api/teacherWorkflow'
import './TeacherPortal.css'
const statuses = [
  ['Present', 'Có mặt'],
  ['Late', 'Đi muộn'],
  ['Excused', 'Vắng có phép'],
  ['Unexcused', 'Vắng không phép'],
]
export function TeacherAttendancePage() {
  const { can } = useStaffAuth()
  const picker = useClassPicker(),
    [session, setSession] = useState(''),
    [message, setMessage] = useState('')
  const plan = useTrainingQuery(
      ['teacher-attendance-sessions', picker.classId],
      () => trainingApi.teachingPlans({ classId: picker.classId }),
      !!picker.classId,
    ),
    sessions = rows(plan.data)
  const activeSession = sessions.some((r) => keyOf(r, 'sessionId') === session)
    ? session
    : keyOf(sessions[0] ?? {}, 'sessionId')
  const roster = useTrainingQuery(
      ['teacher-attendance', activeSession],
      () => trainingApi.attendance(activeSession),
      !!activeSession,
    ),
    list = rows(roster.data, 'entries'),
    people = list.length
      ? list
      : rows(roster.data, 'rows').length
        ? rows(roster.data, 'rows')
        : rows(roster.data)
  const save = useTrainingSave()
  return (
    <ThemedSection as="section" theme="green" className="wf teacher-page">
      <PageHeader
        title="Điểm danh"
        actions={
          <button
            className="primary staff-action-shine"
            type="submit"
            form="attendance-form"
            disabled={
              (!can('attendance.create') && !can('attendance.update')) ||
              !people.length ||
              save.isPending
            }
          >
            <Save size={16} aria-hidden="true" />
            Lưu cập nhật điểm danh
          </button>
        }
      />
      <div className="wf-bar staff-filter-panel">
        {select(
          'Lớp',
          picker.classId,
          (v) => {
            picker.setClass(v)
            setSession('')
            setMessage('')
          },
          picker.options,
          'Chọn',
          { truncateValue: true },
        )}
        {select(
          'Buổi học',
          activeSession,
          (v) => {
            setSession(v)
            setMessage('')
          },
          sessions.map((r) => [
            keyOf(r, 'sessionId'),
            'Buổi ' + text(r, 'sessionNumber') + ' · ' + text(r, 'date'),
          ]),
          'Chọn',
          { truncateValue: true },
        )}
        <button
          type="button"
          className="section-row-action"
          disabled={!picker.classId || plan.isFetching}
          onClick={() => {
            const found = sessions.find((r) => text(r, 'date').slice(0, 10) === localDate())
            setSession(found ? keyOf(found, 'sessionId') : '')
            setMessage(found ? '' : 'Lớp không có buổi học hôm nay.')
          }}
        >
          <CalendarDays size={16} aria-hidden="true" />
          Hôm nay
        </button>
      </div>
      <p role="status">{message}</p>
      {feedback(plan, roster, save, picker.classes)}
      {activeSession && (
        <form
          id="attendance-form"
          key={activeSession}
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const entries = people.map((r) => {
              const rowKey = keyOf(r, 'enrollmentId') || keyOf(r, 'studentId')
              const enrollmentId = text(r, 'enrollmentId') || rowKey
              const studentId = text(r, 'studentId') || null
              return {
                enrollmentId,
                studentId,
                status: form.get('status-' + rowKey),
                note: form.get('note-' + rowKey),
                version: r.version ?? null,
              }
            })
            save.mutate(
              () => trainingApi.saveAttendance({ sessionId: activeSession, entries }),
              { onSuccess: () => setMessage('Đã lưu điểm danh.') },
            )
          }}
        >
          {table(
            [
              { label: 'Học viên và mã học viên', tone: 'emphasis' },
              { label: 'Trạng thái hiện tại', tone: 'status' },
              'Chọn trạng thái điểm danh',
              'Ghi chú buổi học',
            ],
            people.map((r) => {
              const id = keyOf(r, 'enrollmentId') || keyOf(r, 'studentId')
              return {
                key: id,
                cells: [
                  <>
                    <b>{text(r, 'fullName')}</b>
                    <small className="block table-muted">{text(r, 'studentCode')}</small>
                  </>,
                  statuses.find(([key]) => key === r.status)?.[1] || 'Chưa điểm danh',
                  <div key="status"
                    className="attendance-options"
                    role="radiogroup"
                    aria-label={'Trạng thái ' + text(r, 'fullName')}
                  >
                    {statuses.map(([v, l]) => (
                      <label key={v}>
                        <input
                          type="radio"
                          name={'status-' + id}
                          value={v}
                          defaultChecked={r.status === v}
                          required
                        />
                        <span>{l}</span>
                      </label>
                    ))}
                  </div>,
                  <input key="note"
                    aria-label={'Ghi chú ' + text(r, 'fullName')}
                    name={'note-' + id}
                    defaultValue={text(r, 'note')}
                  />,
                ],
              }
            }),
          )}
        </form>
      )}
    </ThemedSection>
  )
}
