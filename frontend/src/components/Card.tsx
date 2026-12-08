import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Card as CardData } from '../api/types'
import CardFormDialog from '../features/card/CardFormDialog'
import { isOverdue } from '../lib/overdue'
import DueDate from './DueDate'
import PriorityBadge from './PriorityBadge'

interface CardProps {
  card: CardData
  boardId: number
  columnId: number
}

export default function Card({ card, boardId, columnId }: CardProps) {
  const [editOpen, setEditOpen] = useState(false)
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
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={() => setEditOpen(true)}
        >
          <Pencil aria-hidden="true" />
          Edit
        </Button>
      </div>

      <CardFormDialog
        boardId={boardId}
        columnId={columnId}
        card={card}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
    </article>
  )
}
