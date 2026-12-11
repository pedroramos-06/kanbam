import type {
  DragCancelEvent,
  DragEndEvent,
  DragMoveEvent,
  DragOverEvent,
  DragStartEvent,
} from '@dnd-kit/core'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { BoardColumn, SortMode } from '../../api/types'
import { buildAnnouncements } from '../../lib/dragAnnouncements'
import {
  cardIdFromDropId,
  columnIdOfCard,
  handleDrop,
  planMove,
  toDropEvent,
  type DropEventInput,
  type MovePlan,
} from '../../lib/dropTarget'

export interface DragPreview {
  columnId: number
  index: number
}

function pointerY(event: DragOverEvent | DragEndEvent): number | undefined {
  const activator = event.activatorEvent
  if (activator && 'clientY' in activator && typeof activator.clientY === 'number') {
    return activator.clientY + event.delta.y
  }
  return undefined
}

function eventInput(event: DragOverEvent | DragEndEvent): DropEventInput {
  return toDropEvent({
    activeId: event.active.id,
    translated: event.active.rect.current.translated,
    over: event.over ? { id: event.over.id, rect: event.over.rect } : null,
    pointerY: pointerY(event),
  })
}

function samePreview(left: DragPreview | null, right: DragPreview | null): boolean {
  return left?.columnId === right?.columnId && left?.index === right?.index
}

/**
 * Owns the drag state the board view needs: which card is lifted, what the
 * drop would become and where the insertion point is. In custom mode the drop
 * is always sent and only the server decides. A sorted view blocks
 * within-column drops because custom order is not on screen, but a
 * cross-column drop is still sent.
 *
 * Announcements are split by urgency: this hook drives the polite live region
 * for the drag itself, and the move mutation announces the final outcome.
 */
export function useBoardDrag(
  columns: BoardColumn[],
  move: (plan: MovePlan) => void,
  sortMode: SortMode,
) {
  const [activeCardId, setActiveCardId] = useState<number | null>(null)
  const [activeWidth, setActiveWidth] = useState<number | null>(null)
  const [preview, setPreview] = useState<DragPreview | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const announcements = useMemo(
    () => buildAnnouncements(columns, sortMode),
    [columns, sortMode],
  )

  const onDragStart = (event: DragStartEvent) => {
    const cardId = cardIdFromDropId(event.active.id)
    setActiveCardId(cardId)
    const rect = event.active.rect?.current
    // dnd-kit's active rect reports the overlay's width, not the source card's.
    // Measure the card itself so the lifted face keeps its size.
    const node =
      cardId === null
        ? null
        : document.querySelector<HTMLElement>(
            `[aria-labelledby="card-${cardId}-title"]`,
          )
    const measured = node?.getBoundingClientRect().width ?? 0
    setActiveWidth(
      measured > 0 ? measured : rect?.initial?.width ?? rect?.translated?.width ?? null,
    )
    setPreview(null)
    if (cardId !== null) {
      setAnnouncement(announcements.onDragStart(event))
    }
  }

  // The drop recomputes from the final pointer, so the insertion line has to
  // follow every move, not only a change of target: crossing the midpoint of
  // the hovered card fires onDragMove and leaves `over` unchanged.
  const updatePreview = (event: DragOverEvent | DragMoveEvent) => {
    const input = eventInput(event)
    const plan = planMove(
      columns,
      input.activeCardId,
      input.overId,
      input.geometry,
      sortMode,
    )
    const sourceColumnId = plan ? columnIdOfCard(columns, plan.cardId) : null
    // Within one column a custom-order drag opens its own gap and a sorted view
    // opens none, so the placeholder is only for the column being crossed into.
    const next =
      plan && sourceColumnId !== plan.targetColumnId
        ? { columnId: plan.targetColumnId, index: plan.targetIndex }
        : null
    setPreview((previous) => (samePreview(previous, next) ? previous : next))
  }

  const onDragOver = (event: DragOverEvent) => {
    updatePreview(event)
    setAnnouncement(announcements.onDragOver(event))
  }

  const onDragMove = (event: DragMoveEvent) => {
    updatePreview(event)
  }

  const onDragEnd = (event: DragEndEvent) => {
    setActiveCardId(null)
    setActiveWidth(null)
    setPreview(null)

    const decision = handleDrop(columns, eventInput(event), move, sortMode)
    if (decision.kind === 'blocked-sorted') {
      toast.info(
        `Reordering is unavailable while sorted by ${sortMode}. Switch to Custom to reorder.`,
      )
      setAnnouncement(announcements.onDragEnd(event))
    } else if (decision.kind === 'move') {
      setAnnouncement('Dropped; waiting for the server.')
    } else {
      setAnnouncement(announcements.onDragEnd(event))
    }
  }

  const onDragCancel = (event: DragCancelEvent) => {
    setActiveCardId(null)
    setActiveWidth(null)
    setPreview(null)
    setAnnouncement(announcements.onDragCancel(event))
  }

  return {
    activeCardId,
    activeWidth,
    preview,
    announcement,
    onDragStart,
    onDragOver,
    onDragMove,
    onDragEnd,
    onDragCancel,
  }
}
