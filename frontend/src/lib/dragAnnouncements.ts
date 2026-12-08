import type { Announcements, UniqueIdentifier } from '@dnd-kit/core'
import type { BoardColumn } from '../api/types'
import { parseDropId } from './dropTarget'

interface CardAnnouncement {
  title: string
  columnName: string
  position: number
  count: number
}

interface TargetAnnouncement {
  columnName: string
  /** 1-based position of the hovered card; null when the target is the column itself. */
  position: number | null
  count: number
}

/**
 * Screen-reader announcements for a keyboard drag. They name the card, the
 * column it is over and its position in that column, because a column name
 * alone does not tell the user where the card will land.
 */
export function buildAnnouncements(columns: BoardColumn[]): Announcements {
  const cards = new Map<number, CardAnnouncement>()
  const columnNames = new Map<number, string>()

  for (const column of columns) {
    columnNames.set(column.id, column.name)
    column.cards.forEach((card, index) => {
      cards.set(card.id, {
        title: card.title,
        columnName: column.name,
        position: index + 1,
        count: column.cards.length,
      })
    })
  }

  const cardTitle = (id: UniqueIdentifier) => {
    const parsed = parseDropId(id)
    return parsed?.type === 'card' ? cards.get(parsed.id)?.title ?? 'card' : 'card'
  }
  const target = (id: UniqueIdentifier): TargetAnnouncement | null => {
    const parsed = parseDropId(id)
    if (!parsed) {
      return null
    }
    if (parsed.type === 'column') {
      const columnName = columnNames.get(parsed.id)
      return columnName === undefined ? null : { columnName, position: null, count: 0 }
    }
    const card = cards.get(parsed.id)
    return card
      ? { columnName: card.columnName, position: card.position, count: card.count }
      : null
  }
  const describeTarget = (id: UniqueIdentifier) => {
    const found = target(id)
    if (!found) {
      return 'the board'
    }
    return found.position === null
      ? `${found.columnName}, at the end`
      : `${found.columnName}, position ${found.position} of ${found.count}`
  }

  return {
    onDragStart({ active }) {
      return `Picked up card ${cardTitle(active.id)}.`
    },
    onDragOver({ active, over }) {
      return over
        ? `Card ${cardTitle(active.id)} is over ${describeTarget(over.id)}.`
        : `Card ${cardTitle(active.id)} is no longer over a column.`
    },
    onDragEnd({ active, over }) {
      return over
        ? `Card ${cardTitle(active.id)} dropped into ${describeTarget(over.id)}.`
        : `Card ${cardTitle(active.id)} dropped.`
    },
    onDragCancel({ active }) {
      return `Dragging card ${cardTitle(active.id)} cancelled.`
    },
  }
}
