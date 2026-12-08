import { closestCorners, pointerWithin, type CollisionDetection } from '@dnd-kit/core'
import { parseDropId } from './dropTarget'

/** A card is a more specific target than the column that contains it. */
function dropRank(id: string | number): number {
  return parseDropId(id)?.type === 'card' ? 0 : 1
}

/**
 * Pointer drags may only land on a droppable the pointer is actually inside, so
 * a release outside every column cancels instead of snapping to the nearest
 * lane. Keyboard drags have no pointer, so they keep the closest-corner search.
 * A card under the pointer wins over the column that contains it.
 */
export const boardCollisionDetection: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) {
    return closestCorners(args)
  }

  return [...pointerWithin(args)].sort(
    (left, right) => dropRank(left.id) - dropRank(right.id),
  )
}
