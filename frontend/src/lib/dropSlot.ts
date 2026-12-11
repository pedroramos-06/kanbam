import type { BoardColumn } from '../api/types'
import type { MovePlan } from './dropTarget'

export interface SlotPosition {
  top: number
  left: number
}

export interface DropSlots {
  /** Where the card came from, used to settle a refused move. */
  source: SlotPosition | null
  /** Where the card will land if the server accepts the move. */
  target: SlotPosition | null
}

function columnElement(columnId: number): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `[aria-labelledby="column-${columnId}-heading"]`,
  )
}

/**
 * The viewport position of the slot at `index`, measured from the list's
 * layout boxes (`<li>`) rather than the cards. A card in flight carries a
 * sortable transform that `getBoundingClientRect` includes; the `<li>` keeps
 * the layout position the card will settle into.
 */
export function columnSlot(columnId: number, index: number): SlotPosition | null {
  const column = columnElement(columnId)
  const list = column?.querySelector<HTMLElement>('[data-card-list]')
  if (!list) {
    return null
  }

  const slots = Array.from(list.querySelectorAll<HTMLElement>('li'))
  if (slots.length === 0) {
    const rect = list.getBoundingClientRect()
    return { top: rect.top, left: rect.left }
  }

  if (index < slots.length) {
    const rect = slots[Math.max(0, index)].getBoundingClientRect()
    return { top: rect.top, left: rect.left }
  }

  const last = slots[slots.length - 1].getBoundingClientRect()
  const gapSource = list.querySelector('ul') ?? list
  const gap =
    slots.length > 1
      ? slots[1].getBoundingClientRect().top - slots[0].getBoundingClientRect().bottom
      : Number.parseFloat(getComputedStyle(gapSource).rowGap) || 0
  return { top: last.bottom + gap, left: last.left }
}

/** The source and target slots for a planned move, measured before it is sent. */
export function dropSlots(plan: MovePlan, columns: BoardColumn[]): DropSlots {
  const sourceColumn = columns.find((column) =>
    column.cards.some((card) => card.id === plan.cardId),
  )
  const sourceIndex = sourceColumn
    ? sourceColumn.cards.findIndex((card) => card.id === plan.cardId)
    : -1

  return {
    source:
      sourceColumn && sourceIndex >= 0
        ? columnSlot(sourceColumn.id, sourceIndex)
        : null,
    target: columnSlot(plan.targetColumnId, plan.targetIndex),
  }
}
