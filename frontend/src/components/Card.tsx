import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { Card as CardData } from '../api/types'
import { boardQueryKey } from '../api/boards'
import { deleteCard } from '../api/cards'
import { ApiError } from '../api/client'
import CardFormDialog from '../features/card/CardFormDialog'
import { isOverdue } from '../lib/overdue'
import ConfirmDialog from './ConfirmDialog'
import DueDate from './DueDate'
import PriorityBadge from './PriorityBadge'

interface CardProps {
  card: CardData
  boardId: number
  columnId: number
}

export default function Card({ card, boardId, columnId }: CardProps) {
  const queryClient = useQueryClient()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const titleId = `card-${card.id}-title`
  const overdue = isOverdue(card.dueDate, new Date())

  const deleteMutation = useMutation({
    mutationFn: () => deleteCard(card.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      setDeleteOpen(false)
    },
    onError: (error) => {
      // A stale tab can ask for a card that is already gone; show the server's
      // message and re-sync the board instead of leaving the UI behind.
      toast.error(error instanceof ApiError ? error.message : 'Could not delete the card.')
      void queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      setDeleteOpen(false)
    },
  })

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
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setEditOpen(true)}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <CardFormDialog
        boardId={boardId}
        columnId={columnId}
        card={card}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete card?"
        description={`“${card.title}” will be deleted from this column. This cannot be undone.`}
        confirmLabel="Delete card"
        onConfirm={() => deleteMutation.mutate()}
        pending={deleteMutation.isPending}
      />
    </article>
  )
}
