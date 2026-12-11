import type { Priority } from '../api/types'

/**
 * Priority reads as an ordered ladder: blue, mustard, orange, purple. The
 * colour lives only on the dot; the badge keeps its quiet surface and always
 * shows the word, so priority is never colour alone. Amber still means full
 * columns and overdue dates, red still means errors: both of those states
 * carry their own word, and the ladder borrows only amber, so red never has
 * to be decoded.
 */
export const PRIORITY_DOT_CLASS: Record<Priority, string> = {
  low: 'bg-priority-low',
  medium: 'bg-priority-medium',
  high: 'bg-priority-high',
  urgent: 'bg-priority-urgent',
}
