import { CalendarDays, CircleAlert } from 'lucide-react'
import type { Card as CardData } from '../api/types'
import { isOverdue } from '../lib/overdue'
import PriorityBadge from './PriorityBadge'

interface CardProps {
  card: CardData
}

export default function Card({ card }: CardProps) {
  const overdue = isOverdue(card.dueDate, new Date())

  return (
    <article className="rounded-lg border border-border bg-card px-4 py-2 text-card-foreground shadow-card">
      <p className="text-sm font-medium break-words">{card.title}</p>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <PriorityBadge priority={card.priority} />

        {card.dueDate ? (
          overdue ? (
            <p className="inline-flex items-center gap-1 text-xs font-medium tabular-nums text-overdue">
              <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
              Overdue · {card.dueDate}
            </p>
          ) : (
            <p className="inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
              <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="sr-only">Due </span>
              {card.dueDate}
            </p>
          )
        ) : null}
      </div>
    </article>
  )
}
