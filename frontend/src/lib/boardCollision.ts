import {
  closestCorners,
  pointerWithin,
  type Collision,
  type CollisionDetection,
  type DroppableContainer,
} from '@dnd-kit/core'
import { parseDropId } from './dropTarget'

/** A card is a more specific target than the column that contains it. */
function dropRank(id: string | number): number {
  return parseDropId(id)?.type === 'card' ? 0 : 1
}

/**
 * A pointer in the gap between two cards, in the column header or in the
 * column's padding is not inside a card, so `pointerWithin` would report the
 * column. That makes every such drop mean "the bottom". Resolve it to the
 * nearest card in the same column instead: the card planner then inserts
 * before or after that neighbour, which is where the pointer is aiming.
 */
function nearestCardInColumn(
  args: Parameters<CollisionDetection>[0],
  column: Collision,
): Collision | null {
  const pointer = args.pointerCoordinates
  const columnRect = args.droppableRects.get(column.id)
  if (!pointer || !columnRect) {
    return null
  }

  let nearest: {
    id: string | number
    container: DroppableContainer
    distance: number
    top: number
  } | null = null

  for (const container of args.droppableContainers) {
    if (
      String(container.id) === String(args.active.id) ||
      parseDropId(container.id)?.type !== 'card'
    ) {
      continue
    }
    const rect = args.droppableRects.get(container.id)
    if (
      !rect ||
      rect.left < columnRect.left ||
      rect.right > columnRect.right
    ) {
      continue
    }

    const distance = Math.abs(pointer.y - (rect.top + rect.height / 2))
    // A tie goes to the card above, so the result never depends on map order.
    if (
      !nearest ||
      distance < nearest.distance ||
      (distance === nearest.distance && rect.top < nearest.top)
    ) {
      nearest = { id: container.id, container, distance, top: rect.top }
    }
  }

  return nearest
    ? {
        id: nearest.id,
        data: { droppableContainer: nearest.container, value: nearest.distance },
      }
    : null
}

/**
 * Pointer drags may only land on a droppable the pointer is actually inside, so
 * a release outside every column cancels instead of snapping to the nearest
 * lane. Keyboard drags have no pointer, so they keep the closest-corner search.
 * A card under the pointer wins over the column that contains it; a pointer in
 * the column but between cards resolves to the nearer card.
 */
export const boardCollisionDetection: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) {
    return closestCorners(args)
  }

  const collisions = [...pointerWithin(args)]
    // The active card follows the pointer, so its own rect is always under it.
    // It is never a target: the card under it, or the nearest neighbour, is.
    .filter((collision) => String(collision.id) !== String(args.active.id))
    .sort((left, right) => dropRank(left.id) - dropRank(right.id))

  if (collisions.some((collision) => parseDropId(collision.id)?.type === 'card')) {
    return collisions
  }

  const column = collisions.find(
    (collision) => parseDropId(collision.id)?.type === 'column',
  )
  if (!column) {
    return collisions
  }

  const nearest = nearestCardInColumn(args, column)
  return nearest ? [nearest, ...collisions] : collisions
}
