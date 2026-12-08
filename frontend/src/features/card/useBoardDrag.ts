import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { useState } from 'react'
import type { BoardColumn, SortMode } from '../../api/types'
import { cardIdFromDropId, handleDrop, toDropEvent, type MovePlan } from '../../lib/dropTarget'

/**
 * Owns the drag state the board view needs: which card is lifted and what a
 * drop turns into. The drop itself is always sent; only the server decides.
 * A sorted view blocks within-column drops because custom order is not on
 * screen, but a cross-column drop is still sent.
 */
export function useBoardDrag(
  columns: BoardColumn[],
  move: (plan: MovePlan) => void,
  sortMode: SortMode = 'custom',
) {
  const [activeCardId, setActiveCardId] = useState<number | null>(null)

  const onDragStart = (event: DragStartEvent) => {
    setActiveCardId(cardIdFromDropId(event.active.id))
  }

  const onDragEnd = (event: DragEndEvent) => {
    setActiveCardId(null)
    handleDrop(
      columns,
      toDropEvent({
        activeId: event.active.id,
        translated: event.active.rect.current.translated,
        over: event.over ? { id: event.over.id, rect: event.over.rect } : null,
      }),
      move,
      sortMode,
    )
  }

  const onDragCancel = () => {
    setActiveCardId(null)
  }

  return { activeCardId, onDragStart, onDragEnd, onDragCancel }
}
