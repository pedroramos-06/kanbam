import { apiRequest } from './client'
import type { BoardSummary } from './types'

export function listBoards(): Promise<BoardSummary[]> {
  return apiRequest<BoardSummary[]>('/api/boards')
}

export function createBoard(name: string): Promise<BoardSummary> {
  return apiRequest<BoardSummary>('/api/boards', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}
