import type { DropAnimationFunction } from '@dnd-kit/core'
import { CSS, type Transform } from '@dnd-kit/utilities'
import { useCallback, useRef, useState } from 'react'
import type { DropSlots, SlotPosition } from '../../lib/dropSlot'
import { cardIdFromDropId } from '../../lib/dropTarget'

/** Matches `--duration-base` and `--ease-standard` from the design tokens. */
const SETTLE_MS = 180
const SETTLE_EASING = 'cubic-bezier(0.2, 0, 0, 1)'

interface PendingDrop {
  settled: Promise<boolean>
  slots: DropSlots
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function settleOverlay(
  node: HTMLElement,
  current: { top: number; left: number },
  transform: Transform,
  destination: SlotPosition,
): Promise<void> {
  const dx = destination.left - current.left
  const dy = destination.top - current.top
  if ((!dx && !dy) || prefersReducedMotion() || typeof node.animate !== 'function') {
    return Promise.resolve()
  }

  const from = CSS.Transform.toString(transform)
  const to = CSS.Transform.toString({
    ...transform,
    x: transform.x + dx,
    y: transform.y + dy,
  })
  const animation = node.animate(
    [{ transform: from }, { transform: to }],
    { duration: SETTLE_MS, easing: SETTLE_EASING, fill: 'forwards' },
  )
  return new Promise((resolve) => {
    animation.onfinish = () => resolve()
  })
}

/**
 * Holds the lifted card where it was released until the server answers, then
 * settles it into the slot the server confirmed: the target slot on a move,
 * the source slot on a refusal.
 *
 * dnd-kit's default drop animation flies the overlay to the active card's rect
 * measured at drop time. That rect is only the destination for a within-column
 * sortable drag: a cross-column move does not touch the source node until the
 * server's board arrives, so the overlay visibly returns to the old column and
 * only then jumps to the server's answer. Waiting for the server and animating
 * to the measured slot means the overlay never claims a position the server
 * has not confirmed.
 */
export function usePendingDrop() {
  const pending = useRef<PendingDrop | null>(null)
  const [heldCardId, setHeldCardId] = useState<number | null>(null)

  const track = useCallback((settled: Promise<boolean>, slots: DropSlots) => {
    pending.current = { settled, slots }
    return settled
  }, [])

  const dropAnimation = useCallback<DropAnimationFunction>(
    ({ active, dragOverlay, transform }) => {
      const drop = pending.current
      pending.current = null
      if (!drop) {
        return
      }

      const cardId = cardIdFromDropId(active.id)
      // Hide the source card immediately, before React re-renders with the
      // held card concealed, so it never flashes at the old slot.
      const node = active.node
      const previousOpacity = node.style.opacity
      node.style.opacity = '0'
      if (cardId !== null) {
        setHeldCardId(cardId)
      }

      return (async () => {
        const succeeded = await drop.settled
        const destination = succeeded ? drop.slots.target : drop.slots.source
        if (destination) {
          await settleOverlay(dragOverlay.node, dragOverlay.rect, transform, destination)
        }
      })().finally(() => {
        node.style.opacity = previousOpacity
        if (cardId !== null) {
          setHeldCardId(null)
        }
      })
    },
    [],
  )

  return { track, dropAnimation, heldCardId }
}
