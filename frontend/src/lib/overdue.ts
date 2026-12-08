const DUE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * A card is overdue when its due date is before today's local date; the due day
 * itself is not overdue. Dates are compared as local calendar days, matching
 * `SPEC.md`'s rule, which is about local dates rather than UTC ones.
 */
export function isOverdue(dueDate: string | null, today: Date): boolean {
  if (dueDate === null) {
    return false
  }

  const match = DUE_DATE_PATTERN.exec(dueDate)
  if (match === null) {
    return false
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const due = new Date(year, month - 1, day)
  const isRealDate =
    due.getFullYear() === year && due.getMonth() === month - 1 && due.getDate() === day
  if (!isRealDate) {
    return false
  }

  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())

  return due < startOfToday
}
