import type { Card as CardData } from '../api/types'
import { isOverdue } from '../lib/overdue'
import DueDate from './DueDate'
import PriorityBadge from './PriorityBadge'

interface CardProps {
  card: CardData
}

export default function Card({ card }: CardProps) {
  const titleId = `card-${card.id}-title`
  const overdue = isOverdue(card.dueDate, new Date())

  return (
    <article
      aria-labelledby={titleId}
      className="rounded-lg border border-border bg-card px-4 py-2 text-card-foreground shadow-card"
    >
      <p id={titleId} className="text-sm font-medium break-words">
        {card.title}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <PriorityBadge priority={card.priority} />
        {card.dueDate ? <DueDate date={card.dueDate} overdue={overdue} /> : null}
      </div>
    </article>
  )
}
