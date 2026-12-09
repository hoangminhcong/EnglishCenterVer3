import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useResource, useSave, localWorkflow, rows, keyOf, text } from '@/services/api/workflow'
import { feedback, tabs, table } from '@/shared/workflow'
import { localDate, teacherPath } from '../api/teacherWorkflow'
import { TeacherMonthPicker } from './TeacherMonthPicker'
import './TeacherPortal.css'
export function TeacherSchedulePage() {
  const { can } = useStaffAuth()
  const [month, setMonth] = useState(localDate().slice(0, 7)),
    [tab, setTab] = useState('MINE'),
    [year, number] = month.split('-').map(Number)
  const schedule = useResource(teacherPath + 'schedule', { year, month: number, tab }, !!number),
    save = useSave()
  const records = rows(schedule.data, tab === 'MINE' ? 'sessions' : 'classes'),
    list = records.length ? records : rows(schedule.data)
  const offset = (new Date(year, number - 1, 1).getDay() + 6) % 7,
    days = new Date(year, number, 0).getDate()
  const trailingDays = (7 - ((offset + days) % 7)) % 7
  function shiftMonth(delta: number) {
    const date = new Date(year, number - 1 + delta, 1)
    setMonth(date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0'))
  }
  return (
    <ThemedSection as="section" theme="teal" className="wf teacher-page">
      <PageHeader title="Lịch giảng dạy" />
      {tabs(
        [
          ['MINE', 'Lịch giảng của tôi'],
          ['OPEN', 'Lớp đang cần giảng viên'],
        ],
        tab,
        setTab,
        'Loại lịch giảng dạy',
      )}
      <div className="calendar-tools wf-bar staff-filter-panel">
        <button type="button" className="section-row-action" aria-label="Tháng trước" onClick={() => shiftMonth(-1)}>
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
        <TeacherMonthPicker value={month} onChange={setMonth} />
        <button type="button" className="section-row-action" aria-label="Tháng sau" onClick={() => shiftMonth(1)}>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
      <div key={tab} className="tab-panel">
        {feedback(schedule, save)}
        {tab === 'MINE' ? (
          <div className="calendar-scroll">
            <div className="wf-calendar">
              {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((v) => (
                <b key={v}>{v}</b>
              ))}
              {Array.from({ length: offset }, (_, i) => (
                <div key={'leading-' + i} aria-hidden="true" />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const date = month + '-' + String(i + 1).padStart(2, '0')
                return (
                  <div key={date} aria-current={date === localDate() ? 'date' : undefined}>
                    <b>{i + 1}</b>
                    {list
                      .filter((r) => text(r, 'date', 'startsAt').slice(0, 10) === date)
                      .map((r, j) => (
                        <small key={keyOf(r, 'sessionId') || j}>
                          <strong>{text(r, 'time', 'schedule')}</strong>
                          <br />
                          {text(r, 'classCode', 'code')}
                          <br />
                          {text(r, 'room')}
                        </small>
                      ))}
                  </div>
                )
              })}
              {Array.from({ length: trailingDays }, (_, i) => (
                <div key={'trailing-' + i} aria-hidden="true" />
              ))}
            </div>
          </div>
        ) : (
          table(
            [
              { label: 'Tên khóa', tone: 'emphasis' },
              'Cơ sở',
              { label: 'Ca dạy', tone: 'support' },
              { label: 'Ngày khai giảng', tone: 'support' },
              { label: 'Nộp đơn', tone: 'status' },
            ],
            list.map((r) => {
              const id = keyOf(r, 'classId'),
                status = text(r, 'requestStatus', 'applicationStatus')
              return {
                key: id,
                cells: [
                  text(r, 'courseName', 'course'),
                  text(r, 'branch', 'branchName'),
                  text(r, 'schedule', 'shift'),
                  text(r, 'startDate', 'startsOn'),
                  status === 'PENDING' ? (
                    'Đang chờ duyệt'
                  ) : status === 'APPROVED' ? (
                    'Đã duyệt'
                  ) : status === 'REJECTED' ? (
                    'Từ chối'
                  ) : (
                    <button
                      type="button"
                      className="section-row-action"
                      disabled={
                        !can('teacher.schedule.request') || save.isPending || r.canApply === false
                      }
                      onClick={() =>
                        save.mutate(() =>
                          localWorkflow.post(teacherPath + 'teaching-requests', { classId: id }),
                        )
                      }
                    >
                      Nộp đơn
                    </button>
                  ),
                ],
              }
            }),
          )
        )}
      </div>
    </ThemedSection>
  )
}
