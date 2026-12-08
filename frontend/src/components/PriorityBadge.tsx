import { cn } from '@/lib/utils'
import type { Priority } from '../api/types'
import { PRIORITY_DOT_CLASS } from '../lib/priority'

interface PriorityBadgeProps {
  priority: Priority
}

export default function PriorityBadge({ priority }: PriorityBadgeProps) {
  return (
    <p className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn('size-2 shrink-0 rounded-full', PRIORITY_DOT_CLASS[priority])}
      />
      {priority}
    </p>
  )
}
