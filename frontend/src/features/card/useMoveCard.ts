import { useMutation, useQueryClient } from '@tanstack/react-query'
import { boardQueryKey } from '../../api/boards'
import { moveCard } from '../../api/cards'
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
  })

  return { move: mutation.mutate, isPending: mutation.isPending }
}
