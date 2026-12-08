import type { Active, Over } from '@dnd-kit/core'
import { describe, expect, it } from 'vitest'
import type { BoardColumn, Card } from '../api/types'
import { buildAnnouncements } from './dragAnnouncements'
import { cardDropId, columnDropId } from './dropTarget'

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
  const announcements = buildAnnouncements(columns)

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

  it('announces the column and position the card was dropped into', () => {
    expect(
      announcements.onDragEnd({ active: active(cardDropId(1)), over: over(cardDropId(4)) }),
    ).toBe('Card Card 1 dropped into Done, position 1 of 1.')
  })

  it('announces a drop at the end of a column', () => {
    expect(
      announcements.onDragEnd({ active: active(cardDropId(1)), over: over(columnDropId(13)) }),
    ).toBe('Card Card 1 dropped into To Do, at the end.')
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
    expect(
      announcements.onDragOver({ active: active('nonsense'), over: over('nonsense') }),
    ).toBe('Card card is over the board.')
  })
})
