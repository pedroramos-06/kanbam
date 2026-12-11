import type { ClientRect } from '@dnd-kit/core'
import { describe, expect, it } from 'vitest'
import { sortingStrategyFor } from './sortStrategy'

function rect(top: number): ClientRect {
  return { top, left: 0, right: 300, bottom: top + 60, width: 300, height: 60 }
}

// Three 60px cards with an 8px gap, dragging the first card down over the
// second. In custom order the second card steps up to open the slot.
const draggingFirstOverSecond = {
  activeNodeRect: rect(0),
  activeIndex: 0,
  overIndex: 1,
  rects: [rect(0), rect(68), rect(136)],
}

describe('sortingStrategyFor', () => {
  it('opens a slot while a custom-order column is reordered', () => {
    const transform = sortingStrategyFor('custom')({
      ...draggingFirstOverSecond,
      index: 1,
    })

    expect(transform?.y).toBe(-68)
  })

  it.each(['date', 'priority'] as const)(
    'opens no slot in %s mode, where the server would refuse the reorder',
    (sortMode) => {
      const strategy = sortingStrategyFor(sortMode)

      // Neither the card below the dragged one nor the dragged card itself
      // moves: there is no gap to promise a reorder that cannot happen.
      expect(strategy({ ...draggingFirstOverSecond, index: 1 })).toBeNull()
      expect(strategy({ ...draggingFirstOverSecond, index: 0 })).toBeNull()
    },
  )
})
