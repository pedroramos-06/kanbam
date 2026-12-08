import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { boardQueryKey, getBoard } from '../api/boards'
import { ApiError } from '../api/client'
import Column from './Column'
import ColumnFormDialog from '../features/column/ColumnFormDialog'

interface BoardViewProps {
  boardId: number
  onBack: () => void
}

export default function BoardView({ boardId, onBack }: BoardViewProps) {
  const [createColumnOpen, setCreateColumnOpen] = useState(false)
  const board = useQuery({
    queryKey: boardQueryKey(boardId),
    queryFn: () => getBoard(boardId),
    // A 4xx will not succeed on retry; only transient server/network failures are retried.
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status < 500) && failureCount < 2,
  })

  return (
    <div className="mt-8 flex flex-col lg:min-h-0 lg:flex-1">
      <div className="flex shrink-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Back to boards"
          onClick={onBack}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        {board.data ? (
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            {board.data.name}
          </h2>
        ) : null}
      </div>

      {board.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading board…</p>
      ) : null}

      {board.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {board.error.message}
        </p>
      ) : null}

      {board.data ? (
        <div
          role="region"
          aria-label="Board columns"
          tabIndex={0}
          className="mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none lg:min-h-0 lg:flex-1 lg:snap-none"
        >
          {board.data.columns.map((column) => (
            <Column key={column.id} boardId={boardId} column={column} />
          ))}
          <div className="flex w-[min(20rem,calc(100vw-3rem))] shrink-0 snap-start items-start lg:w-auto lg:min-w-[16rem] lg:flex-1">
            <Button
              type="button"
              variant="outline"
              className="h-12 w-full border-dashed"
              onClick={() => setCreateColumnOpen(true)}
            >
              <Plus aria-hidden="true" />
              New column
            </Button>
          </div>
        </div>
      ) : null}

      <ColumnFormDialog
        boardId={boardId}
        open={createColumnOpen}
        onOpenChange={setCreateColumnOpen}
      />
    </div>
  )
}
