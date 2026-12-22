import { createElement, type CSSProperties, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Modal } from '@english-center/ui'
import { formatDate, formatDateTimeVi } from '@english-center/utils'
import { keyOf, text, type Row } from '@/services/api/workflowData'

export type Option = readonly [string, string]
export const choice = (values: string[]): Option[] => values.map((v) => [v, v])
export function choices(records: Row[], id: string, ...labels: string[]): Option[] {
  return records.map((r) => [keyOf(r, id), text(r, ...labels) || keyOf(r, id)])
}
export function select(
  label: string,
  value: string,
  change: (v: string) => void,
  options: readonly Option[],
  all = 'Chọn',
  settings: boolean | { disabled?: boolean; truncateValue?: boolean } = false,
) {
  const { disabled, truncateValue } = typeof settings === 'boolean' ? { disabled: settings } : settings
  return (
    <label className="wf-field">
      {label}
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        data-truncate-value={truncateValue || undefined}
        onChange={(e) => change(e.target.value)}
      >
        {truncateValue && <button type="button">{createElement('selectedcontent')}</button>}
        {all && <option value="">{all}</option>}
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function search(
  label: string,
  value: string,
  change: (v: string) => void,
  { icon, placeholder = label }: { icon?: ReactNode; placeholder?: string } = {},
) {
  const input = (
    <input
      type="search"
      placeholder={placeholder}
      value={value}
      onChange={(e) => change(e.target.value)}
    />
  )

  return (
    <label className="wf-field">
      {label}
      {icon ? (
        <span className="wf-search-control">
          {icon}
          {input}
        </span>
      ) : input}
    </label>
  )
}
export function tabs<Value extends string | number>(
  options: ReadonlyArray<readonly [Value, ReactNode]>,
  current: Value,
  change: (v: Value) => void,
  label = 'Chuyển thẻ',
) {
  const activeIndex = options.findIndex(([value]) => value === current)
  return (
    <div className="wf-tabs" data-compact={options.length === 2 || undefined} role="group" aria-label={label}>
      <div
        className="wf-tab-track"
        data-selected={activeIndex >= 0}
        style={
          {
            '--tab-count': options.length,
            '--tab-index': activeIndex,
          } as CSSProperties
        }
      >
        {options.map(([v, l]) => (
          <button type="button" key={v} aria-pressed={v === current} onClick={() => change(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}
const stateTones: Record<string, string> = {
  'Đang tuyển sinh': 'green',
  'Hoạt động': 'green',
  'Đang mở': 'green',
  'Có mặt': 'green',
  'Đã duyệt': 'green',
  Còn: 'green',
  'Đã xếp': 'amber',
  'Đang học': 'green',
  'Bản nháp': 'slate',
  'Lưu trữ': 'slate',
  'Chưa xác định': 'slate',
  'Chưa điểm danh': 'slate',
  'Vắng có phép': 'slate',
  'Tạm dừng': 'amber',
  'Đang chờ duyệt': 'amber',
  'Bảo lưu': 'amber',
  'Đi muộn': 'amber',
  'Ngừng tuyển sinh': 'slate',
  'Đã khóa': 'red',
  'Vắng không phép': 'red',
  Mất: 'red',
  'Từ chối': 'red',
}
type TableHeading = string | { label: string; tone: 'emphasis' | 'support' | 'status' }

export function table(
  headers: TableHeading[],
  records: { key: string; cells: ReactNode[] }[],
  empty = 'Chưa có dữ liệu phù hợp.',
  selection?: { name: string; label: string; value: string; onChange: (key: string) => void },
) {
  const columns = headers.map((heading) => {
    const { label, tone } = typeof heading === 'string' ? { label: heading } : heading
    const numeric = /^(sĩ số|số buổi|học phí|số tiền|thứ tự|buổi|tổng điểm|số câu đúng|điểm (nghe|đọc)|p[1-7]\b)/i.test(
      label,
    )
    return { label, tone, numeric }
  })
  return (
    <div className="wf-table staff-table-frame">
      <table className="staff-table">
        <thead>
          <tr>
            {columns.map(({ label, tone }, i) => (
              <th key={i} scope="col" data-column-tone={tone}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.length ? (
            records.map(({ key, cells }) => (
              <tr
                key={key}
                className={selection ? 'choice-row' : undefined}
                data-selected={selection ? selection.value === key : undefined}
                onClick={selection ? () => selection.onChange(key) : undefined}
              >
                {cells.map((v, i) => (
                  <td
                    key={i}
                    className={columns[i]?.numeric ? 'table-number' : undefined}
                    data-column-tone={columns[i]?.tone}
                  >
                    {selection && i === 0 && (
                      <span className="choice-indicator">
                        <input
                          className="sr-only"
                          type="radio"
                          name={selection.name}
                          value={key}
                          aria-label={selection.label + ' ' + (typeof v === 'string' ? v : key)}
                          checked={selection.value === key}
                          onChange={() => selection.onChange(key)}
                          onClick={(event) => event.stopPropagation()}
                        />
                        <Check size={14} aria-hidden="true" />
                      </span>
                    )}
                    {displayCell(columns[i]?.label ?? '', v)}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td className="wf-empty" colSpan={headers.length}>
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
function displayCell(header: string, value: ReactNode) {
  if (value == null || value === '' || value === '—') {
    return <span className="table-muted">{header === 'Giảng viên' ? 'Chưa phân công' : '—'}</span>
  }
  if (typeof value !== 'string') return value
  if (header === 'Mã lớp') return <span className="table-code">{value}</span>
  if (stateTones[value] && /trạng thái|cam kết|nộp đơn/i.test(header)) {
    return <span className={'state-pill ' + stateTones[value]}>{value}</span>
  }
  if (/ngày|khai giảng|thời điểm/i.test(header) && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return <time dateTime={value}>{formatDate(value)}</time>
  }
  if (/thời điểm|ngày/i.test(header) && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return <time dateTime={value}>{formatDateTimeVi(value)}</time>
  }
  return value
}
export function field(
  label: string,
  name: string,
  value: unknown = '',
  type = 'text',
  required = false,
  attrs: React.InputHTMLAttributes<HTMLInputElement> = {},
) {
  return (
    <label className="wf-field">
      {label}
      {required ? ' *' : ''}
      <input
        name={name}
        type={type}
        defaultValue={String(value ?? '')}
        required={required}
        {...attrs}
      />
    </label>
  )
}
export function formSelect(
  label: string,
  name: string,
  options: readonly Option[],
  value = '',
  required = true,
) {
  return (
    <label className="wf-field">
      {label}
      {required ? ' *' : ''}
      <select aria-label={label} name={name} defaultValue={value} required={required}>
        <option value="">Chọn</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}
export function dialog(title: string, close: () => void, children: ReactNode) {
  return (
    <Modal open title={title} onClose={close} maxWidthClassName="max-w-3xl">
      <div className="wf">{children}</div>
    </Modal>
  )
}
export function formActions(close: () => void, pending: boolean, label = 'Lưu thay đổi') {
  return (
    <div className="wf-actions">
      <button type="button" onClick={close} disabled={pending}>
        Hủy
      </button>
      <button className="primary" disabled={pending}>
        {pending ? 'Đang lưu…' : label}
      </button>
    </div>
  )
}
export function feedback(...states: { error?: Error | null; isLoading?: boolean }[]) {
  const error = states.find((s) => s.error)?.error
  return error ? (
    <p role="alert" className="wf-error">
      {error.message}
    </p>
  ) : states.some((s) => s.isLoading) ? (
    <p role="status">Đang tải…</p>
  ) : null
}
export function values(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault()
  return Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>
}
export const accountStates: Option[] = [
  ['ACTIVE', 'Hoạt động'],
  ['LOCKED', 'Đã khóa'],
  ['DEACTIVATED', 'Ngừng hoạt động'],
]
export const staffRoles: Option[] = [
  ['ADMIN', 'Admin'],
  ['SALES', 'Sale'],
  ['ACADEMIC', 'Giáo vụ'],
  ['TEACHER', 'Giảng viên'],
  ['ACCOUNTANT', 'Kế toán'],
]
export const courseStates: Option[] = [
  ['DRAFT', 'Bản nháp'],
  ['ACTIVE', 'Đang tuyển sinh'],
  ['PAUSED', 'Tạm dừng'],
  ['ARCHIVED', 'Lưu trữ'],
]
export const comboStates: Option[] = [
  ['DRAFT', 'Bản nháp'],
  ['ACTIVE', 'Đang mở'],
  ['PAUSED', 'Tạm dừng'],
  ['ARCHIVED', 'Lưu trữ'],
]
export const translated = (v: string, options: readonly Option[]) =>
  options.find((o) => o[0] === v)?.[1] ?? (v || '—')
