import { apiRequest } from './client'
import type { Board, Card, Priority } from './types'

export interface CardInput {
  title: string
  description: string | null
  dueDate: string | null // yyyy-MM-dd
  priority: Priority
  assigneeId?: number | null
}

export function createCard(columnId: number, input: CardInput): Promise<Card> {
  return apiRequest<Card>(`/api/columns/${columnId}/cards`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateCard(cardId: number, input: CardInput): Promise<Card> {
  return apiRequest<Card>(`/api/cards/${cardId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteCard(cardId: number): Promise<void> {
  return apiRequest<void>(`/api/cards/${cardId}`, { method: 'DELETE' })
}

export function moveCard(
  cardId: number,
  targetColumnId: number,
  targetIndex: number,
): Promise<Board> {
  return apiRequest<Board>(`/api/cards/${cardId}/move`, {
    method: 'POST',
    body: JSON.stringify({ targetColumnId, targetIndex }),
  })
}
