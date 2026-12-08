import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { boardQueryKey } from '../../api/boards'
import { ApiError } from '../../api/client'
import { createColumn, updateColumn, type ColumnInput } from '../../api/columns'
import type { BoardColumn } from '../../api/types'

interface ColumnFormProps {
  boardId: number
  column?: BoardColumn
  onDone: () => void
}

/**
 * The limit is a required integer in 1-99; there is no "unlimited". The check
 * below only turns a value the number input cannot represent cleanly into a
 * message, and the server stays the authority for every rule.
 */
export default function ColumnForm({ boardId, column, onDone }: ColumnFormProps) {
  const queryClient = useQueryClient()
  const id = useId()
  const nameId = `${id}-name`
  const limitId = `${id}-limit`

  const [name, setName] = useState(column?.name ?? '')
  const [wipLimit, setWipLimit] = useState(column ? String(column.wipLimit) : '')
  const [formError, setFormError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (input: ColumnInput) =>
      column ? updateColumn(column.id, input) : createColumn(boardId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      onDone()
    },
    onError: (error) => {
      setFormError(error instanceof ApiError ? error.message : 'Could not save the column.')
      if (error instanceof ApiError && error.code === 'LIMIT_BELOW_CARD_COUNT') {
        // The old limit stays on the server; re-sync so the board behind the
        // dialog shows the count the refusal was based on.
        void queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      }
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    const parsedLimit = Number(wipLimit)
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 99) {
      setFormError('WIP limit must be a whole number between 1 and 99.')
      return
    }

    mutation.mutate({ name: name.trim(), wipLimit: parsedLimit })
  }

  return (
    <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
      <DialogHeader>
        <DialogTitle>{column ? 'Edit column' : 'New column'}</DialogTitle>
        <DialogDescription>
          {column
            ? 'Rename the column or change how many cards it can hold.'
            : 'Add a column with a hard WIP limit.'}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3">
        <div className="grid gap-1">
          <label htmlFor={nameId} className="text-sm font-medium text-foreground">
            Name
          </label>
          <Input
            id={nameId}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            required
          />
        </div>

        <div className="grid gap-1">
          <label htmlFor={limitId} className="text-sm font-medium text-foreground">
            WIP limit
          </label>
          <Input
            id={limitId}
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            step={1}
            value={wipLimit}
            onChange={(event) => setWipLimit(event.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">
            A whole number from 1 to 99. Every column has a hard limit.
          </p>
        </div>
      </div>

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={mutation.isPending}>
          {column ? 'Save changes' : 'Create column'}
        </Button>
      </DialogFooter>
    </form>
  )
}
