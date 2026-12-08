import { describe, expect, it } from 'vitest'
import { isOverdue } from './overdue'

/** A local date, so the test does not depend on the machine's timezone. */
function at(year: number, month: number, day: number, hours = 0, minutes = 0): Date {
  return new Date(year, month - 1, day, hours, minutes)
}

describe('isOverdue', () => {
  it('is overdue the day after the due date', () => {
    expect(isOverdue('2026-12-07', at(2026, 12, 8))).toBe(true)
  })

  it('is not overdue on the due day', () => {
    expect(isOverdue('2026-12-08', at(2026, 12, 8))).toBe(false)
  })

  it('is not overdue on the due day, even at its last minute', () => {
    expect(isOverdue('2026-12-08', at(2026, 12, 8, 23, 59))).toBe(false)
  })

  it('is not overdue before the due date', () => {
    expect(isOverdue('2026-12-09', at(2026, 12, 8))).toBe(false)
  })

  it('is not overdue when there is no due date', () => {
    expect(isOverdue(null, at(2026, 12, 8))).toBe(false)
  })

  it('treats an unparseable due date as not overdue', () => {
    expect(isOverdue('not-a-date', at(2026, 12, 8))).toBe(false)
    expect(isOverdue(' - - ', at(2026, 12, 8))).toBe(false)
  })

  it('treats a date that does not exist as not overdue', () => {
    expect(isOverdue('2026-02-31', at(2026, 12, 8))).toBe(false)
  })

  it('compares local calendar days, not UTC ones, around local midnight', () => {
    // Local midnight is the previous UTC day in every timezone east of UTC.
    // A UTC comparison would call yesterday's card not overdue at 00:00 local.
    expect(isOverdue('2026-12-07', at(2026, 12, 8, 0, 0))).toBe(true)
    expect(isOverdue('2026-12-08', at(2026, 12, 8, 0, 0))).toBe(false)
  })

  it('crosses month and year boundaries', () => {
    expect(isOverdue('2025-12-31', at(2026, 1, 1))).toBe(true)
    expect(isOverdue('2026-01-01', at(2025, 12, 31))).toBe(false)
  })
})
