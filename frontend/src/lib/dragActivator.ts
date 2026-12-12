const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [contenteditable="true"]'

/**
 * A mouse press on a card's body starts a drag. A press that lands on a control
 * belongs to that control, and touch keeps the lane scrollable, so only a mouse
 * press on the card itself qualifies.
 */
export function startsBodyDrag(pointerType: string, target: EventTarget | null): boolean {
  if (pointerType !== 'mouse' || !(target instanceof Element)) {
    return false
  }

  return target.closest(INTERACTIVE_SELECTOR) === null
}
