import { CalendarDays, CircleAlert } from 'lucide-react'
import { formatDueDate } from '../lib/dueDate'

interface DueDateProps {
  date: string
  overdue: boolean
}

export default function DueDate({ date, overdue }: DueDateProps) {
  const label = formatDueDate(date)

  if (overdue) {
    return (
      <p className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-overdue">
        <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
        Overdue · <time dateTime={date}>{label}</time>
      </p>
    )
  }

  return (
    <p className="inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
      <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">Due </span>
      <time dateTime={date}>{label}</time>
    </p>
  )
}
