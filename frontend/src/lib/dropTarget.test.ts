import { describe, expect, it, vi } from 'vitest'
import type { BoardColumn, Card } from '../api/types'
import {
  cardDropId,
  cardIdFromDropId,
  columnDropId,
  columnIdOfCard,
  decideMove,
  handleDrop,
  planMove,
  toDropEvent,
} from './dropTarget'

function card(id: number, position: number): Card {
  return {
    id,
    title: `Card ${id}`,
    description: null,
    dueDate: null,
    priority: 'medium',
    position,
    assignee: null,
  }
}

// Both card columns sit at their limit on purpose: the client must still plan
// and send the move, because only the server decides whether it is allowed.
const columns: BoardColumn[] = [
  {
    id: 11,
    name: 'In Progress',
    wipLimit: 3,
    cards: [card(1, 0), card(2, 1), card(3, 2)],
  },
  {
    id: 12,
    name: 'Done',
    wipLimit: 2,
    cards: [card(4, 0), card(5, 1)],
  },
  { id: 13, name: 'To Do', wipLimit: 10, cards: [] },
]

describe('planMove', () => {
  it('moves a card into another column at the hovered card index', () => {
    expect(planMove(columns, 1, cardDropId(5), undefined, 'custom')).toEqual({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 1,
    })
  })

  it('inserts before the hovered card when the dragged card is above it', () => {
    expect(
      planMove(
        columns,
        1,
        cardDropId(4),
        { activeCenterY: 10, overCenterY: 50 },
        'custom',
      ),
    ).toEqual({ cardId: 1, targetColumnId: 12, targetIndex: 0 })
  })

  it('inserts after the hovered card when the dragged card is below it', () => {
    expect(
      planMove(
        columns,
        1,
        cardDropId(4),
        { activeCenterY: 100, overCenterY: 50 },
        'custom',
      ),
    ).toEqual({ cardId: 1, targetColumnId: 12, targetIndex: 1 })
  })

  it('follows the pointer rather than the dragged card centre when both are known', () => {
    // The grab point is near the card's bottom, so its centre is below the
    // hovered card, but the pointer itself is above it.
    expect(
      planMove(
        columns,
        1,
        cardDropId(4),
        { activeCenterY: 100, overCenterY: 50, pointerY: 10 },
        'custom',
      ),
    ).toEqual({ cardId: 1, targetColumnId: 12, targetIndex: 0 })
  })

  it('drops into an empty column at the bottom', () => {
    expect(planMove(columns, 1, columnDropId(13), undefined, 'custom')).toEqual({
      cardId: 1,
      targetColumnId: 13,
      targetIndex: 0,
    })
  })

  it('plans a move into a full column instead of refusing it', () => {
    // Done holds 2 of 2 cards. The plan must still exist; the server answers.
    expect(planMove(columns, 1, cardDropId(4), undefined, 'custom')).not.toBeNull()
  })

  it('reorders within a column to the hovered index', () => {
    expect(planMove(columns, 1, cardDropId(3), undefined, 'custom')).toEqual({
      cardId: 1,
      targetColumnId: 11,
      targetIndex: 2,
    })
  })

  it('reorders up to the hovered index', () => {
    expect(planMove(columns, 3, cardDropId(1), undefined, 'custom')).toEqual({
      cardId: 3,
      targetColumnId: 11,
      targetIndex: 0,
    })
  })

  it('inserts after a hovered card below its centre and removes the source slot', () => {
    expect(
      planMove(
        columns,
        1,
        cardDropId(3),
        { activeCenterY: 100, overCenterY: 50 },
        'custom',
      ),
    ).toEqual({ cardId: 1, targetColumnId: 11, targetIndex: 2 })
  })

  it('treats a drop above the next card as no move at the original slot', () => {
    expect(
      planMove(
        columns,
        1,
        cardDropId(2),
        { activeCenterY: 10, overCenterY: 50 },
        'custom',
      ),
    ).toBeNull()
  })

  it('drops a card on its own column container at the bottom', () => {
    expect(planMove(columns, 1, columnDropId(11), undefined, 'custom')).toEqual({
      cardId: 1,
      targetColumnId: 11,
      targetIndex: 2,
    })
  })

  it('returns nothing when the card is already at the bottom of its column', () => {
    expect(planMove(columns, 3, columnDropId(11), undefined, 'custom')).toBeNull()
  })

  it('returns nothing when a card is dropped on itself', () => {
    expect(planMove(columns, 1, cardDropId(1), undefined, 'custom')).toBeNull()
  })

  it('returns nothing when there is no drop target', () => {
    expect(planMove(columns, 1, null, undefined, 'custom')).toBeNull()
  })

  it('returns nothing for ids that are not on the board', () => {
    expect(planMove(columns, 99, cardDropId(1), undefined, 'custom')).toBeNull()
    expect(planMove(columns, 1, cardDropId(99), undefined, 'custom')).toBeNull()
    expect(planMove(columns, 1, columnDropId(99), undefined, 'custom')).toBeNull()
    expect(planMove(columns, 1, 'nonsense', undefined, 'custom')).toBeNull()
  })
})

describe('planMove in a sorted mode', () => {
  it('blocks a within-column reorder in date mode', () => {
    expect(planMove(columns, 1, cardDropId(3), undefined, 'date')).toBeNull()
  })

  it('blocks dropping a card on its own column container in priority mode', () => {
    expect(planMove(columns, 1, columnDropId(11), undefined, 'priority')).toBeNull()
  })

  it('still plans a cross-column move in date mode at the bottom', () => {
    // The server ignores targetIndex in a sorted view and appends, so the plan
    // must describe the landing spot the user will actually see.
    expect(
      planMove(columns, 1, cardDropId(4), { activeCenterY: 10, overCenterY: 50 }, 'date'),
    ).toEqual({ cardId: 1, targetColumnId: 12, targetIndex: 2 })
  })
})

describe('decideMove', () => {
  it('reports a sorted within-column drop as blocked and names the column', () => {
    expect(decideMove(columns, 1, cardDropId(3), undefined, 'date')).toEqual({
      kind: 'blocked-sorted',
      columnName: 'In Progress',
    })
  })

  it('reports a sorted drop on the own column container as blocked', () => {
    expect(decideMove(columns, 1, columnDropId(11), undefined, 'priority')).toEqual({
      kind: 'blocked-sorted',
      columnName: 'In Progress',
    })
  })

  it('reports a planned move with the request the server receives', () => {
    expect(decideMove(columns, 1, cardDropId(4), undefined, 'custom')).toEqual({
      kind: 'move',
      plan: { cardId: 1, targetColumnId: 12, targetIndex: 0 },
    })
  })

  it('reports no move when there is nothing to do', () => {
    expect(decideMove(columns, 1, null, undefined, 'custom')).toEqual({ kind: 'none' })
    expect(decideMove(columns, 1, cardDropId(1), undefined, 'custom')).toEqual({ kind: 'none' })
  })
})

describe('columnIdOfCard', () => {
  it('finds the column that holds a card', () => {
    expect(columnIdOfCard(columns, 4)).toBe(12)
  })

  it('returns null for a card that is not on the board', () => {
    expect(columnIdOfCard(columns, 99)).toBeNull()
  })
})

describe('handleDrop', () => {
  it('sends the move even when the target column is full', () => {
    const move = vi.fn()

    handleDrop(columns, { activeCardId: 1, overId: cardDropId(4) }, move, 'custom')

    expect(move).toHaveBeenCalledWith({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 0,
    })
  })

  it('sends nothing when there is no drop target', () => {
    const move = vi.fn()

    handleDrop(columns, { activeCardId: 1, overId: null }, move, 'custom')

    expect(move).not.toHaveBeenCalled()
  })

  it('sends a cross-column drop but nothing for a within-column drop in a sorted mode', () => {
    const move = vi.fn()

    handleDrop(columns, { activeCardId: 1, overId: cardDropId(3) }, move, 'priority')
    expect(move).not.toHaveBeenCalled()

    handleDrop(columns, { activeCardId: 1, overId: cardDropId(4) }, move, 'priority')
    expect(move).toHaveBeenCalledWith({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 2,
    })
  })
})

describe('toDropEvent', () => {
  it('maps the dragged and hovered rects to centre points', () => {
    expect(
      toDropEvent({
        activeId: cardDropId(1),
        translated: { top: 10, height: 20 },
        over: { id: cardDropId(4), rect: { top: 50, height: 20 } },
      }),
    ).toEqual({
      activeCardId: 1,
      overId: cardDropId(4),
      geometry: { activeCenterY: 20, overCenterY: 60 },
    })
  })

  it('carries the pointer position when one is known', () => {
    expect(
      toDropEvent({
        activeId: cardDropId(1),
        translated: { top: 10, height: 20 },
        over: { id: cardDropId(4), rect: { top: 50, height: 20 } },
        pointerY: 42,
      }).geometry,
    ).toEqual({ activeCenterY: 20, overCenterY: 60, pointerY: 42 })
  })

  it('has no geometry when the drag has no translated rect', () => {
    expect(
      toDropEvent({
        activeId: cardDropId(1),
        translated: null,
        over: { id: cardDropId(4), rect: { top: 50, height: 20 } },
      }),
    ).toEqual({ activeCardId: 1, overId: cardDropId(4), geometry: undefined })
  })

  it('has no over id when the drop is outside every target', () => {
    expect(
      toDropEvent({
        activeId: cardDropId(1),
        translated: { top: 10, height: 20 },
        over: null,
      }),
    ).toEqual({ activeCardId: 1, overId: null, geometry: undefined })
  })

  it('reads the card id only from a card activator', () => {
    expect(cardIdFromDropId(cardDropId(7))).toBe(7)
    expect(cardIdFromDropId(columnDropId(11))).toBeNull()
    expect(cardIdFromDropId('nonsense')).toBeNull()
    expect(
      toDropEvent({
        activeId: columnDropId(11),
        translated: null,
        over: null,
      }).activeCardId,
    ).toBe(-1)
  })
})
