import type { Announcements, UniqueIdentifier } from '@dnd-kit/core'
import type { BoardColumn, SortMode } from '../api/types'
import { parseDropId } from './dropTarget'

/**
 * The announcements this module builds always return text, unlike dnd-kit's
 * optional announcement slots. That keeps the caller from carrying a fallback
 * for a message that cannot be missing.
 */
type BoardAnnouncements = {
  [Key in keyof Announcements]: (
    event: Parameters<NonNullable<Announcements[Key]>>[0],
  ) => string
}

/**
 * dnd-kit's own live region is always assertive. The board silences it and
 * announces through its own polite and assertive regions instead.
 */
export const silentAnnouncements: BoardAnnouncements = {
  onDragStart: () => '',
  onDragOver: () => '',
  onDragEnd: () => '',
  onDragCancel: () => '',
}

interface CardAnnouncement {
  title: string
  columnId: number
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
 * alone does not tell the user where the card will land. In a sorted view a
 * within-column drop is blocked, so those announcements say so instead of
 * claiming a move that will not happen.
 */
export function buildAnnouncements(
  columns: BoardColumn[],
  sortMode: SortMode,
): BoardAnnouncements {
  const cards = new Map<number, CardAnnouncement>()
  const columnNames = new Map<number, string>()

  for (const column of columns) {
    columnNames.set(column.id, column.name)
    column.cards.forEach((card, index) => {
      cards.set(card.id, {
        title: card.title,
        columnId: column.id,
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
  /** The source card when the target sits in the source card's own column. */
  const sameColumnCard = (activeId: UniqueIdentifier, overId: UniqueIdentifier) => {
    const parsedActive = parseDropId(activeId)
    const source = parsedActive?.type === 'card' ? cards.get(parsedActive.id) : undefined
    const parsedOver = parseDropId(overId)
    if (!source || !parsedOver) {
      return null
    }
    const targetColumnId =
      parsedOver.type === 'column' ? parsedOver.id : cards.get(parsedOver.id)?.columnId
    return targetColumnId === source.columnId ? source : null
  }

  const sortedBy = sortMode === 'custom' ? null : sortMode

  return {
    onDragStart({ active }) {
      return `Picked up card ${cardTitle(active.id)}.`
    },
    onDragOver({ active, over }) {
      const sameColumn = over ? sameColumnCard(active.id, over.id) : null
      if (sameColumn && sortedBy) {
        return `Card ${cardTitle(active.id)} is over ${sameColumn.columnName}; reordering is unavailable while sorted by ${sortedBy}.`
      }
      return over
        ? `Card ${cardTitle(active.id)} is over ${describeTarget(over.id)}.`
        : `Card ${cardTitle(active.id)} is no longer over a column.`
    },
    onDragEnd({ active, over }) {
      const sameColumn = over ? sameColumnCard(active.id, over.id) : null
      if (sameColumn && sortedBy) {
        return `Card ${cardTitle(active.id)} stayed in ${sameColumn.columnName}; reordering is unavailable while sorted by ${sortedBy}.`
      }
      // The server decides the landing spot, so the drop itself is announced
      // neutrally; the outcome comes from the move mutation.
      return `Card ${cardTitle(active.id)} dropped.`
    },
    onDragCancel({ active }) {
      return `Dragging card ${cardTitle(active.id)} cancelled.`
    },
  }
}
