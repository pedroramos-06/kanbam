import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { boardQueryKey, getBoard } from '../api/boards'
import Column from './Column'

interface BoardViewProps {
  boardId: number
  onBack: () => void
}

export default function BoardView({ boardId, onBack }: BoardViewProps) {
  const board = useQuery({
    queryKey: boardQueryKey(boardId),
    queryFn: () => getBoard(boardId),
  })

  return (
    <div className="mt-8">
      <div className="flex items-center gap-3">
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
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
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
        <div className="mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 lg:overflow-visible">
          {board.data.columns.map((column) => (
            <Column key={column.id} column={column} />
          ))}
        </div>
      ) : null}
    </div>
  )
}
