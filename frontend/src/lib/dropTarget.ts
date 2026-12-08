import type { BoardColumn, SortMode } from '../api/types'

export interface MovePlan {
  cardId: number
  targetColumnId: number
  targetIndex: number
}

export interface DropGeometry {
  activeCenterY: number
  overCenterY: number
}

export interface DropEventInput {
  activeCardId: number
  overId: string | null
  geometry?: DropGeometry
}

interface DropId {
  type: 'card' | 'column'
  id: number
}

const CARD_PREFIX = 'card:'
const COLUMN_PREFIX = 'column:'

export function cardDropId(cardId: number): string {
  return `${CARD_PREFIX}${cardId}`
}

export function columnDropId(columnId: number): string {
  return `${COLUMN_PREFIX}${columnId}`
}

export function parseDropId(id: string | number): DropId | null {
  const value = String(id)

  for (const [prefix, type] of [
    [CARD_PREFIX, 'card'],
    [COLUMN_PREFIX, 'column'],
  ] as const) {
    if (value.startsWith(prefix)) {
      const parsed = Number(value.slice(prefix.length))
      return value.length > prefix.length && Number.isInteger(parsed)
        ? { type, id: parsed }
        : null
    }
  }

  return null
}

export function cardIdFromDropId(id: string | number): number | null {
  const parsed = parseDropId(id)
  return parsed?.type === 'card' ? parsed.id : null
}

export interface DragEndLike {
  activeId: string | number
  translated: { top: number; height: number } | null
  over: { id: string | number; rect: { top: number; height: number } } | null
}

/** Maps the @dnd-kit event onto the plain shape the drop planner reads. */
export function toDropEvent(event: DragEndLike): DropEventInput {
  return {
    activeCardId: cardIdFromDropId(event.activeId) ?? -1,
    overId: event.over ? String(event.over.id) : null,
    geometry:
      event.translated && event.over
        ? {
            activeCenterY: event.translated.top + event.translated.height / 2,
            overCenterY: event.over.rect.top + event.over.rect.height / 2,
          }
        : undefined,
  }
}

function locateCard(
  columns: BoardColumn[],
  cardId: number,
): { column: BoardColumn; index: number } | null {
  for (const column of columns) {
    const index = column.cards.findIndex((card) => card.id === cardId)
    if (index !== -1) {
      return { column, index }
    }
  }

  return null
}

/**
 * Turns a drop on the board into the request the server expects. It never
 * consults the target's limit or free slots: the client does not decide
 * whether a move is allowed, it only says where the card was dropped. In
 * `date` and `priority` modes the view is sorted, so a within-column drop has
 * no meaning and sends nothing; a cross-column drop is still sent.
 */
export function planMove(
  columns: BoardColumn[],
  activeCardId: number,
  overId: string | null,
  geometry?: DropGeometry,
  sortMode: SortMode = 'custom',
): MovePlan | null {
  if (overId === null) {
    return null
  }

  const source = locateCard(columns, activeCardId)
  const target = parseDropId(overId)
  if (!source || !target) {
    return null
  }

  if (target.type === 'column') {
    const column = columns.find((candidate) => candidate.id === target.id)
    if (!column) {
      return null
    }

    if (column.id === source.column.id) {
      if (sortMode !== 'custom') {
        return null
      }
      const bottom = column.cards.length - 1
      return bottom === source.index
        ? null
        : { cardId: activeCardId, targetColumnId: column.id, targetIndex: bottom }
    }

    return {
      cardId: activeCardId,
      targetColumnId: column.id,
      targetIndex: column.cards.length,
    }
  }

  const over = locateCard(columns, target.id)
  if (!over) {
    return null
  }

  if (over.column.id === source.column.id) {
    if (sortMode !== 'custom') {
      return null
    }
    // Sortable semantics: the card takes the hovered card's index.
    return over.index === source.index
      ? null
      : { cardId: activeCardId, targetColumnId: over.column.id, targetIndex: over.index }
  }

  // Across columns the hovered card is the insertion point: above it inserts
  // before, below it inserts after.
  const insertAfter = geometry ? geometry.activeCenterY > geometry.overCenterY : false

  return {
    cardId: activeCardId,
    targetColumnId: over.column.id,
    targetIndex: over.index + (insertAfter ? 1 : 0),
  }
}

export function handleDrop(
  columns: BoardColumn[],
  event: DropEventInput,
  move: (plan: MovePlan) => void,
  sortMode: SortMode = 'custom',
): void {
  const plan = planMove(columns, event.activeCardId, event.overId, event.geometry, sortMode)
  if (plan) {
    move(plan)
  }
}
