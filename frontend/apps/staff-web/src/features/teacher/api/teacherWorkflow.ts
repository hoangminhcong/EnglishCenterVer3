import { useState } from 'react'
import { trainingApi } from '@/features/training/api/trainingApi'
import { useTrainingQuery } from '@/features/training/hooks/useTraining'
import { rows, keyOf, text } from '@/services/api/workflowData'
import type { Option } from '@/shared/workflow'

export function useClassPicker(status = '') {
  const [query, setQuery] = useState('')
  const [selected, setClass] = useState('')
  const classes = useTrainingQuery(['teacher-classes', status, query], () =>
    trainingApi.assignedClasses(status, query),
  )
  const options: Option[] = rows(classes.data).map((r) => [
    keyOf(r, 'classId'),
    [text(r, 'classCode', 'code'), text(r, 'courseName')].filter(Boolean).join(' – '),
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
export function safeLink(value: string) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}
