import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { createBoard, listBoards } from '../api/boards'
import { ApiError } from '../api/client'

const boardsQueryKey = ['boards']

export default function BoardList() {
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
      setFormError(error instanceof ApiError ? error.message : 'Could not create the board.')
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    create.mutate(name.trim())
  }

  return (
    <section aria-labelledby="boards-heading" className="mt-8">
      <h2 id="boards-heading" className="text-lg font-semibold text-slate-900">
        Boards
      </h2>

      <form className="mt-4 flex items-end gap-3" onSubmit={handleSubmit}>
        <div className="flex flex-col gap-1">
          <label htmlFor="board-name" className="text-sm font-medium text-slate-700">
            Board name
          </label>
          <input
            id="board-name"
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-slate-900"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            required
          />
        </div>
        <button
          type="submit"
          className="rounded bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
          disabled={create.isPending}
        >
          Create board
        </button>
      </form>

      {formError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {formError}
        </p>
      ) : null}

      {boards.isPending ? <p className="mt-4 text-sm text-slate-600">Loading boards…</p> : null}

      {boards.isError ? (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {boards.error.message}
        </p>
      ) : null}

      {boards.data ? (
        boards.data.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">No boards yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-2">
            {boards.data.map((board) => (
              <li
                key={board.id}
                className="rounded border border-slate-200 bg-white px-4 py-2 text-slate-900"
              >
                {board.name}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  )
}
