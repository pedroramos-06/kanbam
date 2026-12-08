/**
 * The card count as it reads inside a delete confirmation: "no cards",
 * "1 card", "5 cards". Shared by the column and board confirmations so the two
 * cannot drift apart.
 */
export function cardCountLabel(count: number): string {
  if (count === 0) {
    return 'no cards'
  }
  return count === 1 ? '1 card' : `${count} cards`
}
