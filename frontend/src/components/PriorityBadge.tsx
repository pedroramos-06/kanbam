import { cn } from '@/lib/utils'
import type { Priority } from '../api/types'

/**
 * Priority reads as a quiet-to-strong escalation inside the existing palette:
 * muted ink, muted ink at full strength, Signal Blue, then Ink. Amber stays
 * reserved for full columns and overdue dates, red for errors.
 */
export const PRIORITY_DOT_CLASS: Record<Priority, string> = {
  low: 'bg-muted-foreground/50',
  medium: 'bg-muted-foreground',
  high: 'bg-primary',
  urgent: 'bg-foreground',
}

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
