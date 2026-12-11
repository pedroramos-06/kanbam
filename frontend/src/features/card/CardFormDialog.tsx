import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { Card } from '../../api/types'
import CardForm from './CardForm'

interface CardFormDialogProps {
  boardId: number
  columnId: number
  /** Name of the target column, shown when creating a card. */
  columnName?: string
  card?: Card
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * One dialog for create and edit: the card is absent when creating.
 */
export default function CardFormDialog({
  boardId,
  columnId,
  columnName,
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
          columnName={columnName}
          card={card}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
