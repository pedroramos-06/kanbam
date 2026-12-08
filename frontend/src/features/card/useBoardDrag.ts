import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { useState } from 'react'
import type { BoardColumn } from '../../api/types'
import { cardIdFromDropId, handleDrop, toDropEvent, type MovePlan } from '../../lib/dropTarget'

/**
 * Owns the drag state the board view needs: which card is lifted and what a
 * drop turns into. The drop itself is always sent; only the server decides.
 */
export function useBoardDrag(columns: BoardColumn[], move: (plan: MovePlan) => void) {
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
    )
  }

  const onDragCancel = () => {
    setActiveCardId(null)
  }

  return { activeCardId, onDragStart, onDragEnd, onDragCancel }
}
