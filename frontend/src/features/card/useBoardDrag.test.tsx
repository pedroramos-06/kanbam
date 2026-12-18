import type {
  DragCancelEvent,
  DragEndEvent,
  DragMoveEvent,
  DragOverEvent,
  DragStartEvent,
} from '@dnd-kit/core'
import { act, renderHook } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardColumn, Card } from '../../api/types'
import { cardDropId, columnDropId } from '../../lib/dropTarget'
import { useBoardDrag } from './useBoardDrag'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn() } }))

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

const columns: BoardColumn[] = [
  { id: 11, name: 'In Progress', wipLimit: 3, cards: [card(1, 0), card(2, 1)] },
  { id: 12, name: 'Done', wipLimit: 2, cards: [card(4, 0)] },
]

function dragStart(cardId: number, width = 288.5): DragStartEvent {
  return {
    active: {
      id: cardDropId(cardId),
      rect: { current: { initial: { width } } },
    },
  } as unknown as DragStartEvent
}

/** A drag event whose pointer sits at `pointerY`, since dnd-kit reports the
 *  pointer as the activator's clientY plus the drag delta. */
function pointerEvent(cardId: number, overId: string | null, pointerY?: number) {
  return {
    active: {
      id: cardDropId(cardId),
      rect: { current: { translated: { top: 10, height: 20 } } },
    },
    over: overId
      ? { id: overId, rect: { top: 50, height: 20 } }
      : null,
    ...(pointerY === undefined
      ? {}
      : { activatorEvent: { clientY: 0 }, delta: { x: 0, y: pointerY } }),
  }
}

function dragOver(cardId: number, overId: string | null, pointerY?: number): DragOverEvent {
  return pointerEvent(cardId, overId, pointerY) as unknown as DragOverEvent
}

function dragMove(cardId: number, overId: string | null, pointerY: number): DragMoveEvent {
  return pointerEvent(cardId, overId, pointerY) as unknown as DragMoveEvent
}

function dragEnd(cardId: number, overId: string | null, pointerY?: number): DragEndEvent {
  return pointerEvent(cardId, overId, pointerY) as unknown as DragEndEvent
}

function dragCancel(cardId: number): DragCancelEvent {
  return { active: { id: cardDropId(cardId) }, over: null } as unknown as DragCancelEvent
}

describe('useBoardDrag', () => {
  beforeEach(() => {
    vi.mocked(toast.info).mockClear()
  })

  it('lifts a card, sends its drop and clears the lift', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    expect(result.current.activeCardId).toBe(1)
    expect(result.current.activeWidth).toBe(288.5)

    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(4))))

    expect(result.current.activeCardId).toBeNull()
    expect(result.current.activeWidth).toBeNull()
    expect(move).toHaveBeenCalledWith({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 0,
    })
  })

  it('previews the insertion point in another column and clears it on drop', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragOver(dragOver(1, cardDropId(4))))

    expect(result.current.preview).toEqual({ columnId: 12, index: 0 })

    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(4))))

    expect(result.current.preview).toBeNull()
  })

  it('moves the preview when the pointer crosses the hovered card, not only when the target changes', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    // Entering the upper half of Done's only card inserts before it.
    act(() => result.current.onDragOver(dragOver(1, cardDropId(4), 40)))
    expect(result.current.preview).toEqual({ columnId: 12, index: 0 })

    // Sliding down over the same card without leaving it fires onDragMove only.
    act(() => result.current.onDragMove(dragMove(1, cardDropId(4), 80)))
    expect(result.current.preview).toEqual({ columnId: 12, index: 1 })

    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(4), 80)))
    expect(move).toHaveBeenCalledWith({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 1,
    })
  })

  it('keeps the hover announcement while the pointer moves inside the same target', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragOver(dragOver(1, cardDropId(4), 40)))
    const hovered = result.current.announcement

    act(() => result.current.onDragMove(dragMove(1, cardDropId(4), 80)))

    expect(result.current.announcement).toBe(hovered)
  })

  it('does not preview a within-column move; the sortable gap already shows it', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragOver(dragOver(1, cardDropId(2))))

    expect(result.current.preview).toBeNull()
  })

  it('previews a sorted cross-column drop at the bottom, where the server puts it', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'date'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragOver(dragOver(1, cardDropId(4))))

    expect(result.current.preview).toEqual({ columnId: 12, index: 1 })
  })

  it('announces the pick-up and the hovered target', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    expect(result.current.announcement).toBe('Picked up card Card 1.')

    act(() => result.current.onDragOver(dragOver(1, cardDropId(4))))
    expect(result.current.announcement).toBe('Card Card 1 is over Done, position 1 of 1.')
  })

  it('waits for the server instead of claiming the move on drop', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(4))))

    expect(result.current.announcement).toBe('Dropped; waiting for the server.')
  })

  it('announces a cancelled drag', () => {
    const { result } = renderHook(() => useBoardDrag(columns, vi.fn(), 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragCancel(dragCancel(1)))

    expect(result.current.announcement).toBe('Dragging card Card 1 cancelled.')
  })

  it('sends nothing when the card is dropped outside every column', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragEnd(dragEnd(1, null)))

    expect(result.current.activeCardId).toBeNull()
    expect(move).not.toHaveBeenCalled()
    expect(result.current.announcement).toBe('Card Card 1 dropped.')
  })

  it('blocks a within-column drop in a sorted mode, says so, and still sends a cross-column drop', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'date'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(2))))

    expect(move).not.toHaveBeenCalled()
    expect(toast.info).toHaveBeenCalledWith(
      'Reordering is unavailable while sorted by date. Switch to Custom to reorder.',
    )
    expect(result.current.announcement).toBe(
      'Card Card 1 stayed in In Progress; reordering is unavailable while sorted by date.',
    )

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragEnd(dragEnd(1, cardDropId(4))))
    expect(move).toHaveBeenCalledWith({
      cardId: 1,
      targetColumnId: 12,
      targetIndex: 1,
    })
  })

  it('clears the lift when the drag is cancelled', () => {
    const move = vi.fn()
    const { result } = renderHook(() => useBoardDrag(columns, move, 'custom'))

    act(() => result.current.onDragStart(dragStart(1)))
    act(() => result.current.onDragCancel(dragCancel(1)))

    expect(result.current.activeCardId).toBeNull()
    expect(result.current.preview).toBeNull()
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
