import type { Announcements, UniqueIdentifier } from '@dnd-kit/core'
import type { BoardColumn } from '../api/types'
import { parseDropId } from './dropTarget'

/**
 * Screen-reader announcements for a keyboard drag. They name the card and the
 * column it is over, because position alone is not usable without vision.
 */
export function buildAnnouncements(columns: BoardColumn[]): Announcements {
  const cards = new Map<number, { title: string; columnName: string }>()
  const columnNames = new Map<number, string>()

  for (const column of columns) {
    columnNames.set(column.id, column.name)
    for (const card of column.cards) {
      cards.set(card.id, { title: card.title, columnName: column.name })
    }
  }

  const cardTitle = (id: UniqueIdentifier) => {
    const parsed = parseDropId(id)
    return parsed?.type === 'card' ? cards.get(parsed.id)?.title ?? 'card' : 'card'
  }
  const targetName = (id: UniqueIdentifier) => {
    const parsed = parseDropId(id)
    if (!parsed) {
      return 'the board'
    }
    if (parsed.type === 'column') {
      return columnNames.get(parsed.id) ?? 'the board'
    }
    return cards.get(parsed.id)?.columnName ?? 'the board'
  }

  return {
    onDragStart({ active }) {
      return `Picked up card ${cardTitle(active.id)}.`
    },
    onDragOver({ active, over }) {
      return over
        ? `Card ${cardTitle(active.id)} is over ${targetName(over.id)}.`
        : `Card ${cardTitle(active.id)} is no longer over a column.`
    },
    onDragEnd({ active, over }) {
      return over
        ? `Card ${cardTitle(active.id)} dropped into ${targetName(over.id)}.`
        : `Card ${cardTitle(active.id)} dropped.`
    },
    onDragCancel({ active }) {
      return `Dragging card ${cardTitle(active.id)} cancelled.`
    },
  }
}
