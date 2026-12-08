import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { boardQueryKey, resyncBoard } from '../../api/boards'
import { moveCard } from '../../api/cards'
import { apiErrorMessage } from '../../api/client'
import type { MovePlan } from '../../lib/dropTarget'

export function useMoveCard(boardId: number) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (plan: MovePlan) =>
      moveCard(plan.cardId, plan.targetColumnId, plan.targetIndex),
    onSuccess: (board) => {
      // The server's board is the truth: never keep a locally guessed order.
      queryClient.setQueryData(boardQueryKey(boardId), board)
    },
    onError: (error) => {
      // The card stays where it started: the board is only ever replaced by a
      // server response, so nothing optimistic needs undoing. The message is
      // the server's (it names the column and limit) and the refetch re-syncs a
      // stale tab that dropped into a column another tab had already filled.
      toast.error(apiErrorMessage(error, 'Could not move the card.'))
      void resyncBoard(queryClient, boardId)
    },
  })

  return { move: mutation.mutate, isPending: mutation.isPending }
}
