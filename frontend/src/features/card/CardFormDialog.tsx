import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { Card } from '../../api/types'
import CardForm from './CardForm'

interface CardFormDialogProps {
  boardId: number
  columnId: number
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
