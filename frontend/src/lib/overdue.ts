/**
 * A card is overdue when its due date is before today's local date; the due day
 * itself is not overdue. Dates are compared as local calendar days, matching
 * the server, which also compares local dates rather than UTC ones.
 */
export function isOverdue(dueDate: string | null, today: Date): boolean {
  if (dueDate === null) {
    return false
  }

  const [year, month, day] = dueDate.split('-').map(Number)
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false
  }

  const due = new Date(year, month - 1, day)
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())

  return due < startOfToday
}
