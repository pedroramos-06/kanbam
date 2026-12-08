import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { BoardColumn, Card } from '../../api/types'
import { cardDropId, columnDropId } from '../../lib/dropTarget'
import { useBoardDrag } from './useBoardDrag'

function card(id: number, position: number): Card {
  return {
    id,
    title: `Card ${id}`,
    description: null,
    dueDate: null,
    priority: 'medium',
    position,
  }
}

const columns: BoardColumn[] = [
  { id: 11, name: 'In Progress', wipLimit: 3, cards: [card(1, 0), card(2, 1)] },
  { id: 12, name: 'Done', wipLimit: 2, cards: [card(4, 0)] },
]

function dragStart(cardId: number): DragStartEvent {
  return { active: { id: cardDropId(cardId) } } as unknown as DragStartEvent
}

function dragEnd(cardId: number, overId: string | null): DragEndEvent {
  return {
    active: {
      id: cardDropId(cardId),
      rect: { current: { translated: { top: 10, height: 20 } } },
    },
    over: overId
      ? { id: overId, rect: { top: 50, height: 20 } }
      : null,
  } as unknown as DragEndEvent
}

describe('useBoardDrag', () => {
  it('lifts a card, sends its drop and clears the lift', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    expect(result.current.activeCardId).toBe(1)

    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(4))))

    expect(result.current.activeCardId).toBeNull()
    expect(move).toHaveBeenCalledWith({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 0,
    })
  })

  it('sends nothing when the card is dropped outside every column', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragEnd(dragEnd(1, null)))

    expect(result.current.activeCardId).toBeNull()
    expect(move).not.toHaveBeenCalled()
  })

  it('blocks a within-column drop in a sorted mode but still sends a cross-column drop', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'date'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(2))))
    expect(move).not.toHaveBeenCalled()

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(4))))
    expect(move).toHaveBeenCalledWith({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 0,
    })
  })

  it('clears the lift when the drag is cancelled', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragCancel())

    expect(result.current.activeCardId).toBeNull()
    expect(move).not.toHaveBeenCalled()
  })

  it('treats a column as the lifted id only when it is a card', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'custom'))

    act(() =>
      result.current.onDragStart({
        active: { id: columnDropId(11) },
      } as unknown as DragStartEvent),
    )

    expect(result.current.activeCardId).toBeNull()
  })
})
