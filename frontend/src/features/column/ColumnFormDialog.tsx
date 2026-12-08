import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { BoardColumn } from '../../api/types'
import ColumnForm from './ColumnForm'

interface ColumnFormDialogProps {
  boardId: number
  column?: BoardColumn
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * One dialog for create and edit: the column is absent when creating.
 */
export default function ColumnFormDialog({
  boardId,
  column,
  open,
  onOpenChange,
}: ColumnFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <ColumnForm
          boardId={boardId}
          column={column}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
