import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PageHeader } from '@/shared/components/PageHeader'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { keyOf, text } from '@/services/api/workflowData'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery, useTrainingSave } from '@/features/training/hooks/useTraining'
import { feedback, tabs, table } from '@/shared/workflow'
import { formatDate, getTodayIsoInVietnam } from '@english-center/utils'
import { TeacherMonthPicker } from './TeacherMonthPicker'
import './TeacherPortal.css'
export function TeacherSchedulePage() {
  const { can } = useStaffAuth()
  const today = getTodayIsoInVietnam()
  const [month, setMonth] = useState(today.slice(0, 7)),
    [tab, setTab] = useState('MINE'),
    [year, number] = month.split('-').map(Number)
  const schedule = useTrainingQuery(['schedule', tab, month],
    () => trainingApi.schedule({ year, month: number, tab }), !!number),
    save = useTrainingSave()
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
                  <div key={date} aria-current={date === today ? 'date' : undefined}>
                    <b>{i + 1}</b>
                    {(schedule.data?.sessions ?? [])
                      .filter((r) => text(r, 'date', 'startsAt').slice(0, 10) === date)
                      .map((r, j) => (
                        <small key={keyOf(r, 'sessionId') || j}>
                          <strong>{text(r, 'time', 'scheduleLabel', 'schedule')}</strong>
                          <br />
                          {text(r, 'classCode', 'code')}
                          <br />
                          {text(r, 'roomLabel', 'room')}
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
            (schedule.data?.classes ?? []).map((r) => {
              const id = r.classId, status = r.requestStatus
              return {
                key: id,
                cells: [
                  r.classCode + ' · ' + r.courseName,
                  r.branchName,
                  r.scheduleLabel,
                  r.startDate,
                  status === 'PENDING' ? (
                    'Đang chờ duyệt'
                  ) : status === 'APPROVED' ? (
                    'Đã duyệt'
                  ) : status === 'REJECTED' ? (
                    'Từ chối'
                  ) : r.conflictClassCode ? (
                    <span className="teacher-schedule-conflict">
                      Trùng lịch với lớp {r.conflictClassCode}
                      {r.conflictDate && <time dateTime={r.conflictDate}>Ngày {formatDate(r.conflictDate)}</time>}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="section-row-action"
                      disabled={
                        !can('teacher.schedule.request') ||
                        !r.canApply ||
                        save.isPending ||
                        schedule.isFetching ||
                        schedule.isError
                      }
                      onClick={() => save.mutate(() => trainingApi.apply(id))}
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
