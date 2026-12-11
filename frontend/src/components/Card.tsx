import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { GripVertical, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Card as CardData } from '../api/types'
import { boardQueryKey, resyncBoard } from '../api/boards'
import { deleteCard } from '../api/cards'
import { apiErrorMessage } from '../api/client'
import CardFormDialog from '../features/card/CardFormDialog'
import { cardDropId } from '../lib/dropTarget'
import { isOverdue } from '../lib/overdue'
import ConfirmDialog from './ConfirmDialog'
import DueDate from './DueDate'
import PriorityBadge from './PriorityBadge'

interface CardProps {
  card: CardData
  boardId: number
  columnId: number
  disabled?: boolean
  /** Hidden while the drag overlay settles into this card's slot. */
  concealed?: boolean
}

export default function Card({
  card,
  boardId,
  columnId,
  disabled = false,
  concealed = false,
}: CardProps) {
  const queryClient = useQueryClient()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [hintOpen, setHintOpen] = useState(false)
  const titleId = `card-${card.id}-title`
  const hintId = `card-${card.id}-drag-hint`
  const overdue = isOverdue(card.dueDate, new Date())
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: cardDropId(card.id), disabled })
  const describedBy = [attributes['aria-describedby'], hintId].filter(Boolean).join(' ')

  const deleteMutation = useMutation({
    mutationFn: () => deleteCard(card.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      setDeleteOpen(false)
    },
    onError: (error) => {
      // A stale tab can ask for a card that is already gone; show the server's
      // message and re-sync the board instead of leaving the UI behind.
      toast.error(apiErrorMessage(error, 'Could not delete the card.'))
      void resyncBoard(queryClient, boardId)
      setDeleteOpen(false)
    },
  })

  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        visibility: concealed ? 'hidden' : undefined,
      }}
      aria-labelledby={titleId}
      className={cn(
        'relative rounded-lg border border-border bg-card px-4 py-2 text-card-foreground shadow-card',
        isDragging && 'opacity-40',
      )}
    >
      <div className="flex items-start gap-2">
        <p id={titleId} className="min-w-0 flex-1 text-sm font-medium wrap-break-word">
          {card.title}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="size-11 shrink-0 cursor-grab touch-none active:cursor-grabbing"
          aria-label={`Drag ${card.title}`}
          disabled={disabled}
          ref={setActivatorNodeRef}
          onFocus={() => setHintOpen(true)}
          onBlur={() => setHintOpen(false)}
          {...attributes}
          {...listeners}
          aria-describedby={describedBy}
        >
          <GripVertical aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <PriorityBadge priority={card.priority} />
        {card.dueDate ? <DueDate date={card.dueDate} overdue={overdue} /> : null}
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Edit ${card.title}`}
            onClick={() => setEditOpen(true)}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Delete ${card.title}`}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <p
        id={hintId}
        hidden={!hintOpen}
        className="pointer-events-none absolute top-full right-2 z-10 mt-1 rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-card"
      >
        Space to lift · arrows to move · Esc to cancel
      </p>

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
