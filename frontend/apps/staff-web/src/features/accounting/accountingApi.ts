import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useStaffAuth } from '@/features/auth/hooks/useStaffAuth'
import { staffRequest } from '@/features/auth/services/authService'

export type Option = { id: string; name: string }
export type Fund = 'CASH' | 'BANK'
export const funds: Record<Fund, string> = { BANK: 'Chuyển khoản', CASH: 'Tiền mặt' }
export const money = (n: number) => n.toLocaleString('vi-VN') + '\u00a0₫'
export const dateLabel = (date: string) => date.split('-').reverse().join('/')
export const options = (items: Option[]): [string, string][] => items.map(i => [i.id, i.name])

export type BranchTotal = {
  branchId: string | null
  name: string
  receipts: number
  income: number
  pendingCount: number
  pending: number
  refunds: number
  salaries: number
  expenses: number
  profit: number
}
export type Overview = {
  branches: BranchTotal[]
  products: { branchId: string; product: string; receipts: number; income: number }[]
}
export type Payment = {
  id: string
  enrollmentId: string
  code: string
  originalCode: string
  status: 'PENDING' | 'APPROVED' | 'REFUND'
  studentName: string
  phone: string
  product: string
  branchId: string
  branch: string
  sale: string
  classCode: string
  startDate: string
  originalVnd: number
  amountVnd: number
  refundableVnd: number
  method: Fund | null
  reference: string
  reason: string
  bookedOn: string
  version: number
}
type RefundOption = Pick<Payment, 'enrollmentId' | 'code' | 'studentName' | 'product' | 'branch' |
  'classCode' | 'startDate' | 'bookedOn' | 'amountVnd' | 'refundableVnd'>

export const categories = {
  PRINT: 'In giáo trình',
  UTILITIES: 'Điện nước & Internet',
  MARKETING: 'Quảng cáo tuyển sinh',
  RENT: 'Thuê mặt bằng',
  EQUIPMENT: 'Thiết bị phòng học',
  OTHER: 'Khác',
}
export type Expense = {
  id: string
  code: string
  category: keyof typeof categories
  description: string
  branchId: string | null
  method: Fund
  amountVnd: number
  bookedOn: string
}
export type Rates = {
  teacher: Record<string, number>
  academicBase: number
  perClass: number
  salesBase: number
  percent: number
}
export type Line = {
  employeeId: string
  employeeCode: string
  name: string
  branchId: string | null
  branch: string
  role: 'TEACHER' | 'ACADEMIC' | 'SALES'
  base: number
  classes: number
  perClass: number
  revenue: number
  percent: number
  teaching: { courseId: string; course: string; sessions: number; rate: number }[]
  total: number
  paid: boolean
}
export type Payroll = {
  version: number
  settingsVersion: number
  locked: boolean
  courses: Option[]
  rates: Rates
  lines: Line[]
}
const root = '/staff/accounting/'
const read = <T,>(path: string, month: string) =>
  staffRequest<T>('GET', root + path, undefined, { params: { month } })
const write = (path: string, body: object, verb: 'POST' | 'PUT' = 'POST') =>
  staffRequest<void>(verb, root + path, body)

export const accountingApi = {
  overview: (month: string) => read<Overview>('overview', month),
  payments: (month: string) => read<{ branches: Option[]; items: Payment[] }>('payments', month),
  refundablePayments: () => staffRequest<RefundOption[]>('GET', root + 'refundable-payments'),
  approve: (item: Payment, method: Fund, reference: string) =>
    write('payments/' + item.id + '/approve', { version: item.version, method, reference }),
  refund: (id: string, enrollmentId: string, method: Fund, amountVnd: number, reason: string) =>
    write('refunds', { id, enrollmentId, method, amountVnd, reason }),
  expenses: (month: string) =>
    read<{ branches: Option[]; items: Expense[]; cash: number; bank: number }>('expenses', month),
  expense: (body: Omit<Expense, 'code' | 'bookedOn'>) => write('expenses', body),
  payroll: (month: string) => staffRequest<Payroll>('GET', root + 'payroll/' + month),
}

export function payrollCommands(month: string, data: Payroll) {
  const path = 'payroll/' + month
  const revision = { version: data.version, settingsVersion: data.settingsVersion }
  return {
    configure: (rates: Rates, apply: boolean) => write(path + '/rates', { revision, rates, apply }, 'PUT'),
    edit: (line: Line) => write(path + '/employees/' + line.employeeId, {
      revision, base: line.base, percent: line.percent, perClass: line.perClass,
      teacher: Object.fromEntries(line.teaching.map(t => [t.courseId, t.rate])),
    }, 'PUT'),
    pay: (line: Line) => write(path + '/employees/' + line.employeeId + '/pay',
      { revision, expectedTotal: line.total }),
    lock: () => write(path + '/lock', { revision, locked: !data.locked }, 'PUT'),
  }
}

export function useAccounting<T>(key: string, month: string, fetchData: (period: string) => Promise<T>, enabled = true) {
  const { session } = useStaffAuth()
  return useQuery({
    queryKey: ['staff', 'accounting', session?.user.id, key, month],
    queryFn: () => fetchData(month),
    enabled: enabled && !!session,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: true,
  })
}

export function usePosting() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    retry: false,
    onSuccess: () => Promise.all(['accounting', 'sales', 'training', 'header-notifications'].map(key =>
      cache.invalidateQueries({ queryKey: ['staff', key] }))),
  })
}
