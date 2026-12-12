import type { Card } from '../../api/types'
import { isOverdue } from '../../lib/overdue'
import DueDate from '../../components/DueDate'
import PriorityBadge from '../../components/PriorityBadge'

interface CardDragPreviewProps {
  card: Card
  width?: number
}

export default function CardDragPreview({ card, width }: CardDragPreviewProps) {
  return (
    <div
      style={{
        width,
        maxWidth: 'calc(100vw - 1rem)',
      }}
      className="w-64 cursor-grabbing rounded-lg border border-border bg-card px-4 py-2 text-card-foreground shadow-card ring-1 ring-ring/30 dark:shadow-[0_4px_12px_rgb(0_0_0/0.5),0_1px_3px_rgb(0_0_0/0.4)]"
    >
      <p className="text-sm font-medium break-words">{card.title}</p>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <PriorityBadge priority={card.priority} />
        {card.dueDate ? (
          <DueDate date={card.dueDate} overdue={isOverdue(card.dueDate, new Date())} />
        ) : null}
      </div>
    </div>
  )
}
