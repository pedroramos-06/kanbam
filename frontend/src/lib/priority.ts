import type { Priority } from '../api/types'

/**
 * Priority reads as a quiet-to-strong escalation inside the existing palette:
 * muted ink at half strength, muted ink, Signal Blue, then Ink. Amber stays
 * reserved for full columns and overdue dates, red for errors.
 */
export const PRIORITY_DOT_CLASS: Record<Priority, string> = {
  low: 'bg-muted-foreground/50',
  medium: 'bg-muted-foreground',
  high: 'bg-primary',
  urgent: 'bg-foreground',
}
