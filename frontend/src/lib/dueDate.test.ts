import { describe, expect, it } from 'vitest'
import { formatDueDate } from './dueDate'

describe('formatDueDate', () => {
  it('writes a due date as month and day', () => {
    expect(formatDueDate('2026-12-11')).toBe('Dec 11')
  })

  it('drops the leading zero from a single-digit day', () => {
    expect(formatDueDate('2026-01-05')).toBe('Jan 5')
  })

  it('never shifts the day, whatever the local timezone', () => {
    // Read from the string's parts, never through a Date, so a machine behind
    // UTC cannot turn the 1st into the 31st.
    expect(formatDueDate('2026-01-01')).toBe('Jan 1')
    expect(formatDueDate('2026-12-31')).toBe('Dec 31')
  })

  it('shows anything that is not a due date as it arrived', () => {
    expect(formatDueDate('not-a-date')).toBe('not-a-date')
    expect(formatDueDate('2026-13-01')).toBe('2026-13-01')
    expect(formatDueDate('')).toBe('')
  })
})
