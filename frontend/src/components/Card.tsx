import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { GripVertical, Pencil, Trash2 } from 'lucide-react'
import { useState, type FocusEvent, type PointerEvent } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Card as CardData } from '../api/types'
import { boardQueryKey, resyncBoard } from '../api/boards'
import { deleteCard } from '../api/cards'
import { apiErrorMessage } from '../api/client'
import CardFormDialog from '../features/card/CardFormDialog'
import { startsBodyDrag } from '../lib/dragActivator'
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
  // Position of the keyboard hint while the handle is focused; null hides it.
  const [hintAt, setHintAt] = useState<{ top: number; right: number } | null>(null)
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

  // The whole card drags by mouse, so grabbing its body moves it. Touch keeps
  // using the handle (the body has to stay scrollable), and a press that starts
  // on a control belongs to that control.
  function startBodyDrag(event: PointerEvent<HTMLElement>) {
    if (startsBodyDrag(event.pointerType, event.target)) {
      listeners?.onPointerDown?.(event)
    }
  }

  // The hint is portalled to the body: inside the lane it would be clipped by
  // the card list's scroll container exactly where a keyboard user needs it
  // most, on the last card of a long lane.
  function showHint(event: FocusEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const fitsBelow = rect.bottom + 34 < window.innerHeight
    setHintAt({
      top: fitsBelow ? rect.bottom + 6 : rect.top - 30,
      right: Math.max(8, window.innerWidth - rect.right),
    })
  }

  const deleteMutation = useMutation({
    mutationFn: () => deleteCard(card.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      // Commit the close and the re-render before scheduling focus. Under load
      // the frame callback can run first, while the dialog is still mounted,
      // and its focus restore then drops focus on <body>.
      flushSync(() => setDeleteOpen(false))
      // This card, and the button that opened the dialog, are gone; hand focus
      // to the lane it left rather than dropping it on <body>.
      requestAnimationFrame(() =>
        document.getElementById(`column-${columnId}-heading`)?.focus(),
      )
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
      onPointerDown={startBodyDrag}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        visibility: concealed ? 'hidden' : undefined,
      }}
      aria-labelledby={titleId}
      className={cn(
        // The card shadow is cast by the ground it sits on. On the dark ground
        // it would be invisible, so dark keeps the offset and blur and deepens
        // the wash until the card is still seated rather than pasted on.
        'relative rounded-lg border border-border bg-card px-4 py-2 text-card-foreground shadow-card dark:shadow-[0_1px_2px_rgb(0_0_0/0.4),0_1px_3px_rgb(0_0_0/0.32)]',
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
          onFocus={showHint}
          onBlur={() => setHintAt(null)}
          {...attributes}
          {...listeners}
          aria-describedby={describedBy}
        >
          <GripVertical aria-hidden="true" />
        </Button>
      </div>

      {card.description ? (
        <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
          {card.description}
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <PriorityBadge priority={card.priority} />
        {card.dueDate ? <DueDate date={card.dueDate} overdue={overdue} /> : null}
        {/* A press on a card action belongs to the lane scroller on touch, so
            the ghost fill stays through the press; hover is a pointer-only
            idea and would flash off under the finger. */}
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            aria-label={`Edit ${card.title}`}
            className="hover:bg-transparent active:bg-muted hover:text-foreground active:text-foreground"
            onClick={() => setEditOpen(true)}
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-label={`Delete ${card.title}`}
            className="text-destructive hover:bg-transparent active:bg-destructive/10"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      {createPortal(
        <p
          id={hintId}
          hidden={hintAt === null}
          style={hintAt ?? undefined}
          className="pointer-events-none fixed z-50 max-w-[calc(100vw-1rem)] rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-card"
        >
          Space to lift · arrows to move · Esc to cancel
        </p>,
        document.body,
      )}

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
