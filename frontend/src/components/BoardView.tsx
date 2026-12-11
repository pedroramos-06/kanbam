import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { boardQueryKey, getBoard } from '../api/boards'
import { ApiError } from '../api/client'
import type { Card } from '../api/types'
import CardDragPreview from '../features/card/CardDragPreview'
import { useBoardDrag } from '../features/card/useBoardDrag'
import { useMoveCard } from '../features/card/useMoveCard'
import { usePendingDrop } from '../features/card/usePendingDrop'
import { boardCollisionDetection } from '../lib/boardCollision'
import { silentAnnouncements } from '../lib/dragAnnouncements'
import { dropSlots } from '../lib/dropSlot'
import type { MovePlan } from '../lib/dropTarget'
import BoardHeader from './BoardHeader'
import Column from './Column'
import ColumnFormDialog from '../features/column/ColumnFormDialog'

interface BoardViewProps {
  boardId: number
  onBack: () => void
}

const screenReaderInstructions = {
  draggable:
    'To pick up a card, press space or enter. Use the arrow keys to move it between cards and columns, press space or enter again to drop it, or escape to cancel.',
}

export default function BoardView({ boardId, onBack }: BoardViewProps) {
  const [createColumnOpen, setCreateColumnOpen] = useState(false)
  const [outcome, setOutcome] = useState('')
  const board = useQuery({
    queryKey: boardQueryKey(boardId),
    queryFn: () => getBoard(boardId),
    // A 4xx will not succeed on retry; only transient server/network failures are retried.
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status < 500) && failureCount < 2,
  })
  const { move, isPending } = useMoveCard(boardId, setOutcome)
  const columns = board.data?.columns ?? []
  // The server's board is the only board. The lifted card is held where it was
  // released, then settles into the slot the server confirmed.
  const { track, dropAnimation, heldCardId } = usePendingDrop()
  const moveCard = (plan: MovePlan) => track(move(plan), dropSlots(plan, columns))
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const {
    activeCardId,
    activeWidth,
    preview,
    announcement,
    onDragStart,
    onDragOver,
    onDragMove,
    onDragEnd,
    onDragCancel,
  } = useBoardDrag(columns, moveCard, board.data?.sortMode ?? 'custom')
  const cardsById = new Map<number, Card>()
  for (const column of columns) {
    for (const card of column.cards) {
      cardsById.set(card.id, card)
    }
  }
  const activeCard = activeCardId === null ? null : cardsById.get(activeCardId) ?? null

  return (
    <div className="mt-8 flex flex-col lg:min-h-0 lg:flex-1">
      <div className="flex shrink-0 items-start gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Back to boards"
          onClick={onBack}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        {board.data ? (
          <BoardHeader board={board.data} onBack={onBack} />
        ) : null}
      </div>

      {board.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading board…</p>
      ) : null}

      {board.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {board.error.message}
        </p>
      ) : null}

      {board.data ? (
        <DndContext
          sensors={sensors}
          collisionDetection={boardCollisionDetection}
          accessibility={{
            announcements: silentAnnouncements,
            screenReaderInstructions,
          }}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <div
            role="region"
            aria-label="Board columns"
            aria-busy={isPending}
            tabIndex={0}
            className="mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none lg:min-h-0 lg:flex-1 lg:snap-none"
          >
            {columns.map((column) => (
              <Column
                key={column.id}
                boardId={boardId}
                column={column}
                sortMode={board.data.sortMode}
                dropIndex={
                  preview?.columnId === column.id ? preview.index : undefined
                }
                dragDisabled={isPending}
                concealedCardId={heldCardId}
              />
            ))}
            <div className="flex w-[min(20rem,calc(100vw-5rem))] shrink-0 snap-start items-start lg:w-auto lg:min-w-[16rem] lg:flex-1">
              <Button
                type="button"
                variant="ghost"
                className="h-8 w-full justify-start rounded-xl border border-dashed border-border bg-muted px-3 text-muted-foreground hover:border-primary/40 hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent"
                onClick={() => setCreateColumnOpen(true)}
              >
                <Plus aria-hidden="true" />
                New column
              </Button>
            </div>
          </div>

          <DragOverlay dropAnimation={dropAnimation}>
            {activeCard ? (
              <CardDragPreview
                card={activeCard}
                width={activeWidth ?? undefined}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : null}

      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-drag-announcement="polite"
        className="sr-only"
      >
        {announcement}
      </p>
      <p
        role="status"
        aria-live="assertive"
        aria-atomic="true"
        data-drag-announcement="outcome"
        className="sr-only"
      >
        {outcome}
      </p>

      <ColumnFormDialog
        boardId={boardId}
        open={createColumnOpen}
        onOpenChange={setCreateColumnOpen}
      />
    </div>
  )
}
