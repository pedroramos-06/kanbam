import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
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
import { boardQueryKey } from '../../api/boards'
import { createCard, updateCard, type CardInput } from '../../api/cards'
import { ApiError } from '../../api/client'
import type { Card, Priority } from '../../api/types'

const priorities: readonly Priority[] = ['low', 'medium', 'high', 'urgent']

function isPriority(value: string): value is Priority {
  return (priorities as readonly string[]).includes(value)
}

interface CardFormDialogProps {
  boardId: number
  columnId: number
  card?: Card
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * One dialog for create and edit: the card is absent when creating. The limits
 * are mirrored for a fast form, but the server stays the authority and its
 * message is what the user sees when the two disagree.
 */
export default function CardFormDialog({
  boardId,
  columnId,
  card,
  open,
  onOpenChange,
}: CardFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <CardForm
          boardId={boardId}
          columnId={columnId}
          card={card}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

interface CardFormProps {
  boardId: number
  columnId: number
  card?: Card
  onDone: () => void
}

function CardForm({ boardId, columnId, card, onDone }: CardFormProps) {
  const queryClient = useQueryClient()
  const id = useId()
  const titleId = `${id}-title`
  const descriptionId = `${id}-description`
  const dueDateId = `${id}-due-date`
  const priorityLabelId = `${id}-priority-label`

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
        // The column filled up while the form was open: the server's message
        // names the column and its limit, and the board must be re-synced.
        toast.error(error.message)
        void queryClient.invalidateQueries({ queryKey: boardQueryKey(boardId) })
        onDone()
        return
      }

      setFormError(error instanceof ApiError ? error.message : 'Could not save the card.')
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
        <DialogDescription>
          {card ? 'Update the card and save it to the server.' : 'Add a card to this column.'}
        </DialogDescription>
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
