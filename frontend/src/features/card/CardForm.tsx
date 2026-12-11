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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { boardQueryKey, resyncBoard } from '../../api/boards'
import { createCard, updateCard, type CardInput } from '../../api/cards'
import { ApiError, apiErrorMessage } from '../../api/client'
import type { Card, Priority } from '../../api/types'

const priorities: readonly Priority[] = ['low', 'medium', 'high', 'urgent']

function isPriority(value: string): value is Priority {
  return (priorities as readonly string[]).includes(value)
}

interface CardFormProps {
  boardId: number
  columnId: number
  /** Name of the target column, shown when creating a card. */
  columnName?: string
  card?: Card
  onDone: () => void
}

/**
 * The limits are mirrored for a fast form, but the server stays the authority
 * and its message is what the user sees when the two disagree.
 */
export default function CardForm({ boardId, columnId, columnName, card, onDone }: CardFormProps) {
  const queryClient = useQueryClient()
  const id = useId()
  const titleId = `${id}-title`
  const descriptionId = `${id}-description`
  const dueDateId = `${id}-due-date`
  const priorityLabelId = `${id}-priority-label`
  const dialogDescription = card
    ? 'Update the card and save it to the server.'
    : `Add a card to ${columnName ?? 'this column'}.`

  const [title, setTitle] = useState(card?.title ?? '')
  const [description, setDescription] = useState(card?.description ?? '')
  const [dueDate, setDueDate] = useState(card?.dueDate ?? '')
  const [priority, setPriority] = useState<Priority>(card?.priority ?? 'medium')
  const [formError, setFormError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (input: CardInput) =>
      card ? updateCard(card.id, input) : createCard(columnId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
      onDone()
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'WIP_LIMIT_EXCEEDED') {
        // The column filled up while the form was open. The server's message
        // names the column and its limit; show it where the user's work is,
        // keep the dialog open, and re-sync the board behind it. Closing the
        // dialog would throw away everything typed so far.
        setFormError(error.message)
        void resyncBoard(queryClient, boardId)
        return
      }

      setFormError(apiErrorMessage(error, 'Could not save the card.'))
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    mutation.mutate({
      title: title.trim(),
      description: description.trim() === '' ? null : description,
      dueDate: dueDate === '' ? null : dueDate,
      priority,
    })
  }

  return (
    <form className="grid gap-4" onSubmit={handleSubmit} noValidate>
      <DialogHeader>
        <DialogTitle>{card ? 'Edit card' : 'New card'}</DialogTitle>
        <DialogDescription>{dialogDescription}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-3">
        <div className="grid gap-1">
          <label htmlFor={titleId} className="text-sm font-medium text-foreground">
            Title
          </label>
          <Input
            id={titleId}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            required
          />
        </div>

        <div className="grid gap-1">
          <label htmlFor={descriptionId} className="text-sm font-medium text-foreground">
            Description
          </label>
          <Textarea
            id={descriptionId}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={2000}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1">
            <label htmlFor={dueDateId} className="text-sm font-medium text-foreground">
              Due date
            </label>
            <Input
              id={dueDateId}
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </div>

          <div className="grid gap-1">
            <span id={priorityLabelId} className="text-sm font-medium text-foreground">
              Priority
            </span>
            <Select
              value={priority}
              onValueChange={(value) => {
                if (isPriority(value)) {
                  setPriority(value)
                }
              }}
            >
              <SelectTrigger aria-labelledby={priorityLabelId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {priorities.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
          {card ? 'Save changes' : 'Create card'}
        </Button>
      </DialogFooter>
    </form>
  )
}
