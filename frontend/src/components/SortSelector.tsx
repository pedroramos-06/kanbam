import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  boardQueryKey,
  boardsQueryKey,
  resyncBoard,
  setSortMode,
} from '../api/boards'
import { apiErrorMessage } from '../api/client'
import type { Board, SortMode } from '../api/types'

const SORT_MODES: { value: SortMode; label: string }[] = [
  { value: 'custom', label: 'Custom' },
  { value: 'date', label: 'Date' },
  { value: 'priority', label: 'Priority' },
]

/**
 * The segmented sort control. It only sends the chosen mode; the board it shows
 * afterwards is whatever the server returns, in the order the server returns.
 */
export default function SortSelector({ board }: { board: Board }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (sortMode: SortMode) => setSortMode(board.id, sortMode),
    onSuccess: (updated) => {
      queryClient.setQueryData(boardQueryKey(board.id), updated)
      // The list carries each board's sort mode; refetch it without refetching
      // the open board a second time.
      void queryClient.invalidateQueries({ queryKey: boardsQueryKey, exact: true })
    },
    onError: (error) => {
      // The stored mode is still the server's; show its message and re-sync.
      toast.error(apiErrorMessage(error, 'Could not change the sort order.'))
      void resyncBoard(queryClient, board.id)
    },
  })

  return (
    <ToggleGroup
      type="single"
      value={board.sortMode}
      aria-label="Sort cards"
      disabled={mutation.isPending}
      onValueChange={(value) => {
        const next = SORT_MODES.find((mode) => mode.value === value)
        if (next && next.value !== board.sortMode) {
          mutation.mutate(next.value)
        }
      }}
      className="shrink-0"
    >
      {SORT_MODES.map(({ value, label }) => (
        <ToggleGroupItem key={value} value={value}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
