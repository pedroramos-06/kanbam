import type { Active, Over } from '@dnd-kit/core'
import { describe, expect, it } from 'vitest'
import type { BoardColumn, Card } from '../api/types'
import { buildAnnouncements, silentAnnouncements } from './dragAnnouncements'
import { cardDropId, columnDropId } from './dropTarget'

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
  {
    id: 11,
    name: 'In Progress',
    wipLimit: 3,
    cards: [card(1, 0), card(2, 1), card(3, 2)],
  },
  { id: 12, name: 'Done', wipLimit: 2, cards: [card(4, 0)] },
  { id: 13, name: 'To Do', wipLimit: 10, cards: [] },
]

const active = (id: string) => ({ id }) as unknown as Active
const over = (id: string) => ({ id }) as unknown as Over

describe('buildAnnouncements', () => {
  const announcements = buildAnnouncements(columns, 'custom')

  it('names the picked-up card', () => {
    expect(announcements.onDragStart({ active: active(cardDropId(1)) })).toBe(
      'Picked up card Card 1.',
    )
  })

  it('names the column and position of the card the drag is over', () => {
    expect(
      announcements.onDragOver({ active: active(cardDropId(1)), over: over(cardDropId(4)) }),
    ).toBe('Card Card 1 is over Done, position 1 of 1.')
  })

  it('announces the position within a multi-card column', () => {
    expect(
      announcements.onDragOver({ active: active(cardDropId(1)), over: over(cardDropId(2)) }),
    ).toBe('Card Card 1 is over In Progress, position 2 of 3.')
  })

  it('names a column container as the end of the column', () => {
    expect(
      announcements.onDragOver({
        active: active(cardDropId(1)),
        over: over(columnDropId(13)),
      }),
    ).toBe('Card Card 1 is over To Do, at the end.')
  })

  it('does not claim a landing spot before the server answers', () => {
    expect(
      announcements.onDragEnd({ active: active(cardDropId(1)), over: over(cardDropId(4)) }),
    ).toBe('Card Card 1 dropped.')
  })

  it('announces a drop outside any column', () => {
    expect(announcements.onDragEnd({ active: active(cardDropId(1)), over: null })).toBe(
      'Card Card 1 dropped.',
    )
  })

  it('announces a cancelled drag', () => {
    expect(announcements.onDragCancel({ active: active(cardDropId(1)), over: null })).toBe(
      'Dragging card Card 1 cancelled.',
    )
  })

  it('falls back to neutral names for ids that are not on the board', () => {
    expect(announcements.onDragStart({ active: active('nonsense') })).toBe('Picked up card card.')
    expect(announcements.onDragStart({ active: active(cardDropId(99)) })).toBe(
      'Picked up card card.',
    )
    expect(
      announcements.onDragOver({ active: active('nonsense'), over: over('nonsense') }),
    ).toBe('Card card is over the board.')
    expect(
      announcements.onDragOver({
        active: active(cardDropId(1)),
        over: over(cardDropId(99)),
      }),
    ).toBe('Card Card 1 is over the board.')
    expect(
      announcements.onDragOver({
        active: active(cardDropId(1)),
        over: over(columnDropId(99)),
      }),
    ).toBe('Card Card 1 is over the board.')
    expect(
      announcements.onDragOver({ active: active(cardDropId(1)), over: null }),
    ).toBe('Card Card 1 is no longer over a column.')
  })
})

describe('silentAnnouncements', () => {
  it('returns no text for any drag event', () => {
    expect(silentAnnouncements.onDragStart({ active: active(cardDropId(1)) })).toBe('')
    expect(
      silentAnnouncements.onDragOver({
        active: active(cardDropId(1)),
        over: over(cardDropId(2)),
      }),
    ).toBe('')
    expect(
      silentAnnouncements.onDragEnd({
        active: active(cardDropId(1)),
        over: over(cardDropId(2)),
      }),
    ).toBe('')
    expect(
      silentAnnouncements.onDragCancel({
        active: active(cardDropId(1)),
        over: null,
      }),
    ).toBe('')
  })
})

describe('buildAnnouncements in a sorted mode', () => {
  const date = buildAnnouncements(columns, 'date')
  const priority = buildAnnouncements(columns, 'priority')

  it('says a within-column hover cannot reorder in date mode', () => {
    expect(date.onDragOver({ active: active(cardDropId(1)), over: over(cardDropId(2)) })).toBe(
      'Card Card 1 is over In Progress; reordering is unavailable while sorted by date.',
    )
  })

  it('says a within-column hover on its own column cannot reorder in priority mode', () => {
    expect(
      priority.onDragOver({ active: active(cardDropId(1)), over: over(columnDropId(11)) }),
    ).toBe(
      'Card Card 1 is over In Progress; reordering is unavailable while sorted by priority.',
    )
  })

  it('says a within-column drop stayed put in date mode', () => {
    expect(date.onDragEnd({ active: active(cardDropId(1)), over: over(cardDropId(2)) })).toBe(
      'Card Card 1 stayed in In Progress; reordering is unavailable while sorted by date.',
    )
  })

  it('says a within-column drop on its own column stayed put in priority mode', () => {
    expect(
      priority.onDragEnd({ active: active(cardDropId(1)), over: over(columnDropId(11)) }),
    ).toBe(
      'Card Card 1 stayed in In Progress; reordering is unavailable while sorted by priority.',
    )
  })

  it('keeps the normal cross-column announcements while dragging', () => {
    expect(date.onDragOver({ active: active(cardDropId(1)), over: over(cardDropId(4)) })).toBe(
      'Card Card 1 is over Done, position 1 of 1.',
    )
    expect(date.onDragEnd({ active: active(cardDropId(1)), over: over(cardDropId(4)) })).toBe(
      'Card Card 1 dropped.',
    )
  })

  it('keeps the neutral fallback for ids that are not on the board', () => {
    expect(date.onDragEnd({ active: active(cardDropId(1)), over: over('nonsense') })).toBe(
      'Card Card 1 dropped.',
    )
    expect(date.onDragEnd({ active: active('nonsense'), over: over('nonsense') })).toBe(
      'Card card dropped.',
    )
  })
})
