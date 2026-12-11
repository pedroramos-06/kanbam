import type { BoardColumn, SortMode } from '../api/types'

export interface MovePlan {
  cardId: number
  targetColumnId: number
  targetIndex: number
}

export interface DropGeometry {
  activeCenterY: number
  overCenterY: number
  /** Current pointer Y, when the drag came from a pointer rather than a keyboard. */
  pointerY?: number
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
  pointerY?: number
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
            ...(event.pointerY === undefined ? {} : { pointerY: event.pointerY }),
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

/** The column that holds a card, or null when the card is not on the board. */
export function columnIdOfCard(columns: BoardColumn[], cardId: number): number | null {
  return locateCard(columns, cardId)?.column.id ?? null
}

/**
 * What a drop means. `blocked-sorted` is a client-side view rule from the spec
 * (UI-6): custom order is not on screen, so a within-column drop is not sent.
 * Everything else that is not a move is `none`; the client never refuses a move
 * because a column is full, so the server always gets the last word there.
 */
export type MoveDecision =
  | { kind: 'move'; plan: MovePlan }
  | { kind: 'blocked-sorted'; columnName: string }
  | { kind: 'none' }

/**
 * Turns a drop on the board into the request the server expects. It never
 * consults the target's limit or free slots: the client does not decide
 * whether a move is allowed, it only says where the card was dropped. In
 * `date` and `priority` modes the view is sorted, so a within-column drop has
 * no meaning and is reported as blocked; a cross-column drop is still sent and
 * lands at the bottom, which is what the server does.
 */
export function decideMove(
  columns: BoardColumn[],
  activeCardId: number,
  overId: string | null,
  geometry: DropGeometry | undefined,
  sortMode: SortMode,
): MoveDecision {
  if (overId === null) {
    return { kind: 'none' }
  }

  const source = locateCard(columns, activeCardId)
  const target = parseDropId(overId)
  if (!source || !target) {
    return { kind: 'none' }
  }

  if (target.type === 'column') {
    const column = columns.find((candidate) => candidate.id === target.id)
    if (!column) {
      return { kind: 'none' }
    }

    if (column.id === source.column.id) {
      if (sortMode !== 'custom') {
        return { kind: 'blocked-sorted', columnName: column.name }
      }
      const bottom = column.cards.length - 1
      return bottom === source.index
        ? { kind: 'none' }
        : {
            kind: 'move',
            plan: { cardId: activeCardId, targetColumnId: column.id, targetIndex: bottom },
          }
    }

    return {
      kind: 'move',
      plan: {
        cardId: activeCardId,
        targetColumnId: column.id,
        targetIndex: column.cards.length,
      },
    }
  }

  const over = locateCard(columns, target.id)
  if (!over) {
    return { kind: 'none' }
  }

  if (over.column.id === source.column.id) {
    if (sortMode !== 'custom') {
      return { kind: 'blocked-sorted', columnName: over.column.name }
    }
    if (!geometry) {
      // Keyboard drags have no pointer geometry; sortable semantics take the
      // hovered card's index.
      return over.index === source.index
        ? { kind: 'none' }
        : {
            kind: 'move',
            plan: {
              cardId: activeCardId,
              targetColumnId: over.column.id,
              targetIndex: over.index,
            },
          }
    }
    // Pointer drags can land between cards. Insert before or after the hovered
    // card, then remove the active card's own slot from the count.
    const insertAfter =
      (geometry.pointerY ?? geometry.activeCenterY) > geometry.overCenterY
    let targetIndex = over.index + (insertAfter ? 1 : 0)
    if (source.index < targetIndex) {
      targetIndex -= 1
    }
    return targetIndex === source.index
      ? { kind: 'none' }
      : {
          kind: 'move',
          plan: {
            cardId: activeCardId,
            targetColumnId: over.column.id,
            targetIndex,
          },
        }
  }

  // Across columns the hovered card is the insertion point: above it inserts
  // before, below it inserts after. A sorted view appends, so its target index
  // is the bottom; the server ignores the value but the preview must match it.
  if (sortMode !== 'custom') {
    return {
      kind: 'move',
      plan: {
        cardId: activeCardId,
        targetColumnId: over.column.id,
        targetIndex: over.column.cards.length,
      },
    }
  }

  const insertAfter = geometry
    ? (geometry.pointerY ?? geometry.activeCenterY) > geometry.overCenterY
    : false

  return {
    kind: 'move',
    plan: {
      cardId: activeCardId,
      targetColumnId: over.column.id,
      targetIndex: over.index + (insertAfter ? 1 : 0),
    },
  }
}

/** The request for a drop, or null when there is nothing to send. */
export function planMove(
  columns: BoardColumn[],
  activeCardId: number,
  overId: string | null,
  geometry: DropGeometry | undefined,
  sortMode: SortMode,
): MovePlan | null {
  const decision = decideMove(columns, activeCardId, overId, geometry, sortMode)
  return decision.kind === 'move' ? decision.plan : null
}

export function handleDrop(
  columns: BoardColumn[],
  event: DropEventInput,
  move: (plan: MovePlan) => void,
  sortMode: SortMode,
): MoveDecision {
  const decision = decideMove(
    columns,
    event.activeCardId,
    event.overId,
    event.geometry,
    sortMode,
  )
  if (decision.kind === 'move') {
    move(decision.plan)
  }
  return decision
}
