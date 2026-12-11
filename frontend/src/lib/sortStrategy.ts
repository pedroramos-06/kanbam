import type { SortingStrategy } from '@dnd-kit/sortable'
import { verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { SortMode } from '../api/types'

/**
 * A sorted view shows an order the server derives from the card's fields, not
 * the stored one, so there is no slot to open: a within-column drag would
 * promise a reorder the server refuses (`REORDER_NOT_ALLOWED_WHILE_SORTED`).
 * Returning no transform leaves every card where it is while the drag overlay
 * still follows the pointer, and cross-column drops keep working because the
 * cards stay sortable and droppable.
 */
export const noDisplacement: SortingStrategy = () => null

export function sortingStrategyFor(sortMode: SortMode): SortingStrategy {
  return sortMode === 'custom' ? verticalListSortingStrategy : noDisplacement
}
