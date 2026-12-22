import { useSearchParams } from 'react-router-dom'
import { ThemedSection } from '@/shared/components/ThemedSection'
import { useCurrentTime } from '@/shared/time/useCurrentTime'
import { OverviewPage } from './OverviewPage'
import { PaymentsPage } from './PaymentsPage'
import { PayrollPage } from './PayrollPage'
import { ExpensesPage } from './ExpensesPage'
import './accounting.css'

const sections = { overview: OverviewPage, payments: PaymentsPage, payroll: PayrollPage, expenses: ExpensesPage }

export default function AccountingPage({ page = 'overview' }: { page?: keyof typeof sections }) {
  const current = useCurrentTime().todayYmdVn.slice(0, 7)
  const [params, setParams] = useSearchParams()
  const candidate = params.get('month') ?? ''
  const month = /^(19\d\d|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(candidate) ? candidate : current
  const Section = sections[page]
  const picker = <label className="wf-field">Kỳ tháng
    <input type="month" min="1900-01" max="9999-12" value={month}
      onChange={event => {
        if (event.target.validity.valid && event.target.value) setParams({ month: event.target.value })
      }} />
  </label>
  return (
    <ThemedSection as="section" theme="ocean" className="wf finance">
      <Section key={params.toString()} picker={picker} current={current} month={month} />
    </ThemedSection>
  )
}
