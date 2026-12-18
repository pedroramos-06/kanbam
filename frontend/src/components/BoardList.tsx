import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { boardsQueryKey, createBoard, listBoards } from '../api/boards'
import { apiErrorMessage } from '../api/client'

interface BoardListProps {
  onSelectBoard: (boardId: number) => void
}

export default function BoardList({ onSelectBoard }: BoardListProps) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const boards = useQuery({ queryKey: boardsQueryKey, queryFn: listBoards })

  const create = useMutation({
    mutationFn: createBoard,
    onSuccess: () => {
      setName('')
      setFormError(null)
      return queryClient.invalidateQueries({ queryKey: boardsQueryKey })
    },
    onError: (error) => {
      setFormError(apiErrorMessage(error, 'Could not create the board.'))
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    create.mutate(name.trim())
  }

  return (
    // The boards, not a card, are the page's content, so the heading owns the
    // gap below the app title and the rows run to the page's full measure.
    <section aria-labelledby="boards-heading" className="mt-12">
      <h2
        id="boards-heading"
        tabIndex={-1}
        className="w-fit rounded-sm text-2xl font-semibold tracking-tight text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
      >
        Boards
      </h2>

      <form
        className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={handleSubmit}
      >
        <div className="flex w-full flex-col gap-1 sm:max-w-xs">
          <label htmlFor="board-name" className="text-sm font-medium text-foreground">
            Board name
          </label>
          <Input
            id="board-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            required
          />
        </div>
        <Button
          type="submit"
          className="w-full sm:w-auto"
          disabled={create.isPending}
        >
          Create board
        </Button>
      </form>

      {formError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      {boards.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading boards…</p>
      ) : null}

      {boards.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {boards.error.message}
        </p>
      ) : null}

      {boards.data ? (
        boards.data.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No boards yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-2">
            {boards.data.map((board) => (
              <li key={board.id}>
                <button
                  type="button"
                  onClick={() => onSelectBoard(board.id)}
                  className="w-full rounded-lg border border-border bg-card px-4 py-2 text-left text-card-foreground shadow-card transition-colors duration-fast ease-standard hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {board.name}
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  )
}
