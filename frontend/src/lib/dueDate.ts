const DUE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

/**
 * A due date as it is written on a card: `Dec 11`. The parts are read straight
 * from the string, so no timezone can move the day, and a value that is not a
 * server-valid due date is shown as it arrived rather than as `NaN`.
 */
export function formatDueDate(dueDate: string): string {
  const match = DUE_DATE_PATTERN.exec(dueDate)
  if (match === null) {
    return dueDate
  }

  const month = Number(match[2])
  if (month < 1 || month > MONTHS.length) {
    return dueDate
  }

  return `${MONTHS[month - 1]} ${Number(match[3])}`
}
