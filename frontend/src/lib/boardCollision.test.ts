import type { CollisionDetection } from '@dnd-kit/core'
import { describe, expect, it } from 'vitest'
import { boardCollisionDetection } from './boardCollision'
import { cardDropId, columnDropId } from './dropTarget'

interface Rect {
  top: number
  left: number
  width: number
  height: number
}

function collisionArgs(
  pointer: { x: number; y: number } | null,
  rects: Record<string, Rect>,
): Parameters<CollisionDetection>[0] {
  const ids = Object.keys(rects)

  return {
    active: { id: cardDropId(1) },
    collisionRect: { top: 0, left: 0, width: 10, height: 10, bottom: 10, right: 10 },
    droppableContainers: ids.map((id) => ({ id })),
    droppableRects: new Map(
      ids.map((id) => {
        const rect = rects[id]
        return [
          id,
          {
            ...rect,
            bottom: rect.top + rect.height,
            right: rect.left + rect.width,
          },
        ]
      }),
    ),
    pointerCoordinates: pointer,
  } as unknown as Parameters<CollisionDetection>[0]
}

const column = { top: 0, left: 0, width: 100, height: 200 }
const card = { top: 40, left: 10, width: 80, height: 20 }

describe('boardCollisionDetection', () => {
  it('returns no target when the pointer is outside every droppable', () => {
    const args = collisionArgs({ x: 500, y: 500 }, {
      [columnDropId(11)]: column,
      [cardDropId(2)]: card,
    })

    expect(boardCollisionDetection(args)).toEqual([])
  })

  it('prefers the card under the pointer over its containing column', () => {
    const args = collisionArgs({ x: 50, y: 50 }, {
      [columnDropId(11)]: column,
      [cardDropId(2)]: card,
    })

    expect(boardCollisionDetection(args).map((collision) => collision.id)).toEqual([
      cardDropId(2),
      columnDropId(11),
    ])
  })

  it('never targets the active card, whose rect follows the pointer', () => {
    const moving = { top: 40, left: 10, width: 80, height: 20 }
    const other = { top: 70, left: 10, width: 80, height: 20 }
    const args = collisionArgs({ x: 50, y: 50 }, {
      [columnDropId(11)]: column,
      [cardDropId(1)]: moving,
      [cardDropId(2)]: other,
    })

    expect(boardCollisionDetection(args).map((collision) => collision.id)).toEqual([
      cardDropId(2),
      columnDropId(11),
    ])
  })

  it('resolves a gap between two cards to the nearer card', () => {
    const second = { top: 40, left: 10, width: 80, height: 20 }
    const third = { top: 70, left: 10, width: 80, height: 20 }

    const above = collisionArgs({ x: 50, y: 62 }, {
      [columnDropId(11)]: column,
      [cardDropId(2)]: second,
      [cardDropId(3)]: third,
    })
    expect(boardCollisionDetection(above)[0]?.id).toBe(cardDropId(2))

    const below = collisionArgs({ x: 50, y: 68 }, {
      [columnDropId(11)]: column,
      [cardDropId(2)]: second,
      [cardDropId(3)]: third,
    })
    expect(boardCollisionDetection(below)[0]?.id).toBe(cardDropId(3))
  })

  it('resolves the empty space below the last card to that card', () => {
    const args = collisionArgs({ x: 50, y: 150 }, {
      [columnDropId(11)]: column,
      [cardDropId(2)]: card,
    })

    expect(boardCollisionDetection(args).map((collision) => collision.id)).toEqual([
      cardDropId(2),
      columnDropId(11),
    ])
  })

  it('targets an empty column when it holds no cards', () => {
    const args = collisionArgs({ x: 50, y: 150 }, {
      [columnDropId(13)]: column,
    })

    expect(boardCollisionDetection(args).map((collision) => collision.id)).toEqual([
      columnDropId(13),
    ])
  })

  it('resolves the column header to its first card', () => {
    const first = { top: 60, left: 10, width: 80, height: 20 }
    const args = collisionArgs({ x: 50, y: 20 }, {
      [columnDropId(11)]: column,
      [cardDropId(2)]: first,
    })

    expect(boardCollisionDetection(args)[0]?.id).toBe(cardDropId(2))
  })

  it('falls back to the column when no card sits in its horizontal band', () => {
    const outside = { top: 40, left: 200, width: 80, height: 20 }
    const args = collisionArgs({ x: 50, y: 50 }, {
      [columnDropId(11)]: column,
      [cardDropId(2)]: outside,
    })

    expect(boardCollisionDetection(args).map((collision) => collision.id)).toEqual([
      columnDropId(11),
    ])
  })

  it('falls back to the closest corners for a keyboard drag with no pointer', () => {
    const args = collisionArgs(null, {
      [columnDropId(11)]: column,
      [columnDropId(12)]: { top: 500, left: 0, width: 100, height: 200 },
    })

    expect(boardCollisionDetection(args).map((collision) => collision.id)).toEqual([
      columnDropId(11),
      columnDropId(12),
    ])
  })
})
