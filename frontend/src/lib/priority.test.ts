import { describe, expect, it } from 'vitest'
import { PRIORITY_DOT_CLASS } from './priority'

describe('PRIORITY_DOT_CLASS', () => {
  it('gives every priority its own background token', () => {
    const classes = Object.values(PRIORITY_DOT_CLASS)

    expect(new Set(classes).size).toBe(classes.length)
    for (const className of classes) {
      expect(className).toMatch(/^bg-/)
    }
  })
})
