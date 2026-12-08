import { describe, expect, it } from 'vitest'
import { cardCountLabel } from './cards'

describe('cardCountLabel', () => {
  it('says there are no cards when the count is zero', () => {
    expect(cardCountLabel(0)).toBe('no cards')
  })

  it('uses the singular for one card', () => {
    expect(cardCountLabel(1)).toBe('1 card')
  })

  it('uses the plural above one', () => {
    expect(cardCountLabel(5)).toBe('5 cards')
  })
})
