import { useDroppable } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { boardQueryKey, resyncBoard } from '../api/boards'
import { apiErrorMessage } from '../api/client'
import { deleteColumn } from '../api/columns'
import type { BoardColumn, SortMode } from '../api/types'
import { cardCountLabel } from '../lib/cards'
import { cardDropId, columnDropId } from '../lib/dropTarget'
import { sortingStrategyFor } from '../lib/sortStrategy'
import Card from './Card'
import CardFormDialog from '../features/card/CardFormDialog'
import ColumnFormDialog from '../features/column/ColumnFormDialog'
import ConfirmDialog from './ConfirmDialog'

/**
 * The meter draws one segment per slot so the limit stays countable, but a
 * segment narrower than about 6px stops reading as a segment. A lane never
 * narrows past 16rem, so the meter is always at least ~230px wide and 16
 * segments stay well clear of that floor. Above 16 slots each segment stands
 * for a group and the fill becomes proportional, so a limit of 99 neither
 * collapses into a dotted rule nor forces the lane wider than its share.
 */
const MAX_METER_SEGMENTS = 16

interface ColumnProps {
  boardId: number
  column: BoardColumn
  /** The board's view order; a sorted view opens no reorder slot. */
  sortMode: SortMode
  /** Insertion index to show while a card is dragged into this column. */
  dropIndex?: number
  dragDisabled?: boolean
  /** Card currently settling into place; it keeps its slot but is not shown. */
  concealedCardId?: number | null
}

function DropLine({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      data-drop-line
      className={cn(
        'pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-primary',
        className,
      )}
    />
  )
}

export default function Column({
  boardId,
  column,
  sortMode,
  dropIndex,
  dragDisabled = false,
  concealedCardId = null,
}: ColumnProps) {
  const queryClient = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const count = column.cards.length
  const isFull = count >= column.wipLimit
  const headingId = `column-${column.id}-heading`
  const { setNodeRef } = useDroppable({ id: columnDropId(column.id) })
  // A stale preview index must never render a line outside the list.
  const previewIndex =
    dropIndex !== undefined && dropIndex >= 0 && dropIndex <= count ? dropIndex : undefined
  const isDropTarget = previewIndex !== undefined

  const deleteMutation = useMutation({
    mutationFn: () => deleteColumn(column.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      // Commit the close and the re-render before scheduling focus. Under load
      // the frame callback can run first, while the dialog is still mounted,
      // and its focus restore then drops focus on <body>.
      flushSync(() => setDeleteOpen(false))
      // The lane and every control in it are gone; focus the board itself so
      // the next Tab starts somewhere real.
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('[aria-label="Board columns"]')?.focus(),
      )
    },
    onError: (error) => {
      // A stale tab can ask for a column that is already gone; show the
      // server's message and re-sync instead of leaving the UI behind.
      toast.error(apiErrorMessage(error, 'Could not delete the column.'))
      void resyncBoard(queryClient, boardId)
      setDeleteOpen(false)
    },
  })

  const segmentCount = Math.min(column.wipLimit, MAX_METER_SEGMENTS)
  // A lane holding cards never draws as empty, even when one card is a rounding
  // error at a large limit; the exact number sits in the readout beside it.
  const filledSegments =
    count === 0 ? 0 : Math.max(1, Math.round((count / column.wipLimit) * segmentCount))

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      data-drop-target={isDropTarget ? 'true' : undefined}
      className={cn(
        'flex w-[min(20rem,calc(100vw-5rem))] min-w-0 shrink-0 snap-start flex-col rounded-xl border border-border bg-muted p-3 transition-colors duration-fast lg:w-auto lg:min-w-[16rem] lg:flex-1',
        isDropTarget && 'border-primary/50 ring-2 ring-primary/30',
      )}
    >
      <header className="shrink-0">
        <div className="flex h-6 items-center gap-2">
          <h3
            id={headingId}
            tabIndex={-1}
            className="min-w-0 flex-1 truncate rounded-sm text-sm font-semibold text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
          >
            {column.name}
          </h3>

          {isFull ? (
            <p className="inline-flex shrink-0 items-center gap-1 rounded-md bg-full-surface px-2 py-0.5 text-xs font-medium text-full-foreground">
              <CircleAlert role="img" aria-label="Column is full" className="size-3.5 text-full" />
              Full
            </p>
          ) : null}

          <span className="relative shrink-0 text-sm tabular-nums text-muted-foreground">
            <span aria-hidden="true">
              {count}/{column.wipLimit}
            </span>
            <span className="sr-only">{`${count} of ${column.wipLimit} cards`}</span>
          </span>
        </div>

        <div aria-hidden="true" className="mt-2 flex gap-0.5">
          {Array.from({ length: segmentCount }, (_, index) => (
            <span
              key={index}
              data-filled={index < filledSegments}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                index < filledSegments
                  ? isFull
                    ? 'bg-full'
                    : 'bg-primary'
                  : 'border border-capacity-empty',
              )}
            />
          ))}
        </div>

        {/* Pointer-only hover for the header actions, as on a card: a touch
            press belongs to the lane, so the quiet state holds through it. */}
        <div className="mt-2 flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setCreateOpen(true)}
          >
            <Plus aria-hidden="true" />
            New card
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Edit column"
            className="ml-auto hover:bg-transparent active:bg-muted"
            onClick={() => setEditOpen(true)}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Delete column"
            className="text-destructive hover:bg-transparent active:bg-destructive/10"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </header>

      <CardFormDialog
        boardId={boardId}
        columnId={column.id}
        columnName={column.name}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />

      <ColumnFormDialog
        boardId={boardId}
        column={column}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete column?"
        description={`“${column.name}” will be deleted with ${cardCountLabel(count)}. This cannot be undone.`}
        confirmLabel="Delete column"
        onConfirm={() => deleteMutation.mutate()}
        pending={deleteMutation.isPending}
      />

      <div data-card-list className="mt-3 flex min-h-24 flex-1 flex-col rounded-lg">
        {column.cards.length === 0 ? (
          previewIndex === 0 ? (
            <div
              aria-hidden="true"
              data-drop-line
              className="h-16 rounded-lg border border-dashed border-primary/60 bg-primary/5"
            />
          ) : (
            <p className="text-sm text-muted-foreground">No cards yet.</p>
          )
        ) : (
          <SortableContext
            items={column.cards.map((card) => cardDropId(card.id))}
            strategy={sortingStrategyFor(sortMode)}
          >
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              {column.cards.map((card, index) => (
                <li key={card.id} className="relative">
                  {previewIndex === index ? (
                    <DropLine className={index === 0 ? 'top-0' : '-top-1'} />
                  ) : null}
                  <Card
                    card={card}
                    boardId={boardId}
                    columnId={column.id}
                    disabled={dragDisabled}
                    concealed={concealedCardId === card.id}
                  />
                  {previewIndex === column.cards.length &&
                  index === column.cards.length - 1 ? (
                    <DropLine className="bottom-0" />
                  ) : null}
                </li>
              ))}
            </ul>
          </SortableContext>
        )}
      </div>
    </section>
  )
}
