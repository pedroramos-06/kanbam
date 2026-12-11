import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { boardQueryKey, resyncBoard } from '../../api/boards'
import { moveCard } from '../../api/cards'
import { apiErrorMessage } from '../../api/client'
import type { Board } from '../../api/types'
import type { MovePlan } from '../../lib/dropTarget'

/** The server's board is the truth; describe the landing spot from it. */
function movedMessage(board: Board, cardId: number): string {
  for (const column of board.columns) {
    const index = column.cards.findIndex((card) => card.id === cardId)
    if (index !== -1) {
      return `Moved to ${column.name}, position ${index + 1} of ${column.cards.length}.`
    }
  }

  return 'Move complete.'
}

export function useMoveCard(
  boardId: number,
  onOutcome?: (message: string) => void,
) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (plan: MovePlan) =>
      moveCard(plan.cardId, plan.targetColumnId, plan.targetIndex),
    onSuccess: (board, plan) => {
      // The server's board is the truth: never keep a locally guessed order.
      queryClient.setQueryData(boardQueryKey(boardId), board)
      // Announced only after the server answers, so a refusal can never be
      // preceded by a success message.
      onOutcome?.(movedMessage(board, plan.cardId))
    },
    onError: async (error) => {
      // The card stays where it started: the board is only ever replaced by a
      // server response, so nothing optimistic needs undoing. The message is
      // the server's (it names the column and limit) and the refetch re-syncs a
      // stale tab that dropped into a column another tab had already filled.
      const message = apiErrorMessage(error, 'Could not move the card.')
      toast.error(message)
      onOutcome?.(`Move refused: ${message}`)
      // Await the re-sync: the caller holds the drag overlay until this settles,
      // so a refused card must be back in place before the overlay is released.
      await resyncBoard(queryClient, boardId)
    },
  })

  return {
    // Resolves true when the server accepted the move and false when it
    // refused, so the board view can settle the lifted card into the confirmed
    // slot. It never rejects: a refusal is already reported by the toast and
    // the assertive outcome.
    move: (plan: MovePlan) => {
      // Clear the previous outcome so an identical message is announced again.
      onOutcome?.('')
      return mutation.mutateAsync(plan).then(
        () => true,
        () => false,
      )
    },
    isPending: mutation.isPending,
  }
}
