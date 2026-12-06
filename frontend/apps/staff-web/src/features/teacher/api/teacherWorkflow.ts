import { useState } from 'react'
import { rows, useResource, keyOf, text } from '@/services/api/workflow'
import type { Option } from '@/shared/workflow'

export const teacherPath = '/staff/teacher/'
export function useClassPicker(status = '') {
  const [query, setQuery] = useState('')
  const [selected, setClass] = useState('')
  const classes = useResource(teacherPath + 'classes', { q: query, teachingStatus: status })
  const options: Option[] = rows(classes.data).map((r) => [
    keyOf(r, 'classId'),
    [text(r, 'code', 'classCode'), text(r, 'courseName')].filter(Boolean).join(' – '),
  ])
  const classId = options.some(([id]) => id === selected) ? selected : options[0]?.[0] || ''
  return {
    query,
    setQuery,
    classId,
    setClass,
    classes,
    options,
  }
}
export function localDate(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}
export const teachingStates = [
  ['TEACHING', 'Đang dạy'],
  ['COMPLETED', 'Hoàn thành'],
] as const
export function safeLink(value: string) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}
