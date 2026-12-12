import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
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
  boardQueryKey,
  boardsQueryKey,
  deleteBoard,
  renameBoard,
  resyncBoard,
} from '../api/boards'
import { apiErrorMessage } from '../api/client'
import type { Board } from '../api/types'
import { cardCountLabel } from '../lib/cards'
import ConfirmDialog from './ConfirmDialog'
import SortSelector from './SortSelector'

interface BoardHeaderProps {
  board: Board
  onBack: () => void
}

/**
 * The board title, its sort selector and its rename/delete actions. Renaming
 * re-syncs the board and the board list; deleting leaves the view through
 * `onBack`, because the board no longer exists to show.
 */
export default function BoardHeader({ board, onBack }: BoardHeaderProps) {
  const queryClient = useQueryClient()
  const id = useId()
  const nameId = `${id}-name`
  const [renameOpen, setRenameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [name, setName] = useState(board.name)
  const [formError, setFormError] = useState<string | null>(null)

  const totalCards = board.columns.reduce(
    (total, column) => total + column.cards.length,
    0,
  )

  const rename = useMutation({
    mutationFn: (newName: string) => renameBoard(board.id, newName),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: boardQueryKey(board.id) }),
        // The board list is a prefix of every board detail key, so the list
        // invalidation must be exact or it refetches the open board twice.
        queryClient.invalidateQueries({ queryKey: boardsQueryKey, exact: true }),
      ])
      setRenameOpen(false)
    },
    onError: (error) => {
      setFormError(apiErrorMessage(error, 'Could not rename the board.'))
    },
  })

  const remove = useMutation({
    mutationFn: () => deleteBoard(board.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: boardsQueryKey, exact: true })
      // Commit the view switch before scheduling focus. Under load the frame
      // callback can run before the list exists, and the dialog's focus restore
      // then drops focus on <body>.
      flushSync(() => {
        setDeleteOpen(false)
        onBack()
      })
      // The board is gone; drop its cached detail so a stale list entry cannot
      // flash it back before the next request returns 404.
      queryClient.removeQueries({ queryKey: boardQueryKey(board.id) })
      // The list is where the user lands; put focus on its heading rather than
      // letting it fall to <body> with the closed dialog.
      requestAnimationFrame(() => document.getElementById('boards-heading')?.focus())
    },
    onError: (error) => {
      // A stale tab can ask for a board that is already gone; show the
      // server's message and re-sync instead of leaving the UI behind.
      toast.error(apiErrorMessage(error, 'Could not delete the board.'))
      void queryClient.invalidateQueries({
        queryKey: boardsQueryKey,
        exact: true,
        refetchType: 'all',
      })
      void resyncBoard(queryClient, board.id)
      setDeleteOpen(false)
    },
  })

  function openRename() {
    setName(board.name)
    setFormError(null)
    setRenameOpen(true)
  }

  function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    rename.mutate(name.trim())
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <h2 className="min-w-0 flex-1 basis-full truncate text-2xl font-semibold tracking-tight text-foreground sm:basis-0">
        {board.name}
      </h2>

      <SortSelector board={board} />

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Rename board"
          className="hover:bg-transparent active:bg-muted"
          onClick={openRename}
        >
          <Pencil aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Delete board"
          className="text-destructive hover:bg-transparent active:bg-destructive/10"
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      <Dialog
        open={renameOpen}
        onOpenChange={(open) => {
          // Dismissal (Escape, outside click, the close button) is refused
          // while the request is in flight; the success path closes the dialog
          // itself.
          if (!open && rename.isPending) {
            return
          }
          setRenameOpen(open)
        }}
      >
        <DialogContent showCloseButton={!rename.isPending}>
          <form className="grid gap-4" onSubmit={handleRename} noValidate>
            <DialogHeader>
              <DialogTitle>Rename board</DialogTitle>
              <DialogDescription>Change the board name.</DialogDescription>
            </DialogHeader>

            <div className="grid gap-1">
              <label htmlFor={nameId} className="text-sm font-medium text-foreground">
                Board name
              </label>
              <Input
                id={nameId}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                required
              />
            </div>

            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={rename.isPending}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={rename.isPending}>
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete board?"
        description={`“${board.name}” will be deleted with ${cardCountLabel(totalCards)}. This cannot be undone.`}
        confirmLabel="Delete board"
        onConfirm={() => remove.mutate()}
        pending={remove.isPending}
      />
    </div>
  )
}
