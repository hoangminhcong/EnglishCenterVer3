import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { useState } from 'react'
import { useResource, useSave, localWorkflow, rows, keyOf, text } from '@/services/api/workflow'
import { feedback, tabs, table } from '@/shared/workflow'
import { localDate, teacherPath } from '../api/teacherWorkflow'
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
  function shiftMonth(delta: number) {
    const date = new Date(year, number - 1 + delta, 1)
    setMonth(date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0'))
  }
  return (
    <section className="wf">
      <h1>Lịch giảng dạy</h1>
      {tabs(
        [
          ['MINE', 'Lịch giảng của tôi'],
          ['OPEN', 'Lớp đang cần giảng viên'],
        ],
        tab,
        setTab,
      )}
      <div className="calendar-tools">
        <button aria-label="Tháng trước" onClick={() => shiftMonth(-1)}>
          ‹
        </button>
        <label className="wf-field">
          Tháng
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </label>
        <button aria-label="Tháng sau" onClick={() => shiftMonth(1)}>
          ›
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
                <div key={'pad' + i} />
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
            </div>
          </div>
        ) : (
          table(
            ['Tên khóa', 'Cơ sở', 'Ca dạy', 'Ngày khai giảng', 'Nộp đơn'],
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
    </section>
  )
}
