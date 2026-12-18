import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BoardColumn } from '../api/types'
import { columnSlot, dropSlots } from './dropSlot'

function rect(top: number, left: number, height = 52, width = 200): DOMRect {
  return {
    top,
    left,
    height,
    width,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect
}

function renderColumn(columnId: number, slotCount: number, offset = 0) {
  const section = document.createElement('section')
  section.setAttribute('aria-labelledby', `column-${columnId}-heading`)
  const list = document.createElement('div')
  list.setAttribute('data-card-list', '')
  const ul = document.createElement('ul')
  ul.style.rowGap = '8px'
  list.append(ul)
  section.append(list)
  document.body.append(section)

  for (let index = 0; index < slotCount; index++) {
    const slot = document.createElement('li')
    vi.spyOn(slot, 'getBoundingClientRect').mockReturnValue(
      rect(offset + 100 + index * 60, 20),
    )
    ul.append(slot)
  }

  return { section, list, ul }
}

function columns(...entries: Array<[number, number[]]>): BoardColumn[] {
  return entries.map(([id, cardIds]) => ({
    id,
    name: `Column ${id}`,
    wipLimit: 10,
    cards: cardIds.map((cardId, position) => ({
      id: cardId,
      title: `Card ${cardId}`,
      description: null,
      dueDate: null,
      priority: 'medium' as const,
      position,
      assignee: null,
    })),
  }))
}

describe('columnSlot', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('measures the layout box of the slot at the index', () => {
    renderColumn(11, 3)

    expect(columnSlot(11, 0)).toEqual({ top: 100, left: 20 })
    expect(columnSlot(11, 2)).toEqual({ top: 220, left: 20 })
  })

  it('puts an appended card one gap below the last slot', () => {
    renderColumn(11, 3)

    // Slots are 52 tall and 60 apart, so the gap is 8.
    expect(columnSlot(11, 3)).toEqual({ top: 280, left: 20 })
  })

  it('uses the list container for an empty column', () => {
    const { list } = renderColumn(13, 0)
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(rect(300, 20, 96))

    expect(columnSlot(13, 0)).toEqual({ top: 300, left: 20 })
  })

  it('returns null when the column is not on screen', () => {
    expect(columnSlot(99, 0)).toBeNull()
  })
})

describe('dropSlots', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('measures the source and target slots of a cross-column move', () => {
    renderColumn(11, 3)
    renderColumn(12, 1, 300)

    expect(
      dropSlots(
        { cardId: 2, targetColumnId: 12, targetIndex: 1 },
        columns([11, [1, 2, 3]], [12, [4]]),
      ),
    ).toEqual({
      source: { top: 160, left: 20 },
      target: { top: 460, left: 20 },
    })
  })

  it('measures both slots in the same column for a reorder', () => {
    renderColumn(11, 3)

    expect(
      dropSlots(
        { cardId: 1, targetColumnId: 11, targetIndex: 2 },
        columns([11, [1, 2, 3]]),
      ),
    ).toEqual({
      source: { top: 100, left: 20 },
      target: { top: 220, left: 20 },
    })
  })

  it('has no source slot when the card is not on the board', () => {
    renderColumn(12, 1)

    expect(
      dropSlots(
        { cardId: 99, targetColumnId: 12, targetIndex: 0 },
        columns([12, [4]]),
      ),
    ).toEqual({
      source: null,
      target: { top: 100, left: 20 },
    })
  })
})
