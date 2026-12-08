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
import type { Board, BoardSummary, SortMode } from '../api/types'

const SORT_MODE_LABELS: Record<SortMode, string> = {
  custom: 'Custom',
  date: 'Date',
  priority: 'Priority',
}

const SORT_MODES = (Object.keys(SORT_MODE_LABELS) as SortMode[]).map((value) => ({
  value,
  label: SORT_MODE_LABELS[value],
}))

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
      // Keep the cached list summary in step without a second request. The list
      // only renders names today, but its sortMode must not go stale.
      queryClient.setQueryData<BoardSummary[]>(boardsQueryKey, (boards) =>
        boards?.map((summary) =>
          summary.id === updated.id ? { ...summary, sortMode: updated.sortMode } : summary,
        ),
      )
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
      aria-busy={mutation.isPending}
      onValueChange={(value) => {
        const next = SORT_MODES.find((mode) => mode.value === value)
        if (next && !mutation.isPending) {
          mutation.mutate(next.value)
        }
      }}
      className="shrink-0 aria-busy:opacity-60"
    >
      {SORT_MODES.map(({ value, label }) => (
        <ToggleGroupItem key={value} value={value}>
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
