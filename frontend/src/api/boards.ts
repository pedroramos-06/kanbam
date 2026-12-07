import { apiRequest } from './client'
import type { Board, BoardSummary } from './types'

export const boardsQueryKey = ['boards']

export function boardQueryKey(boardId: number) {
  return ['boards', boardId]
}

export function listBoards(): Promise<BoardSummary[]> {
  return apiRequest<BoardSummary[]>('/api/boards')
}

export function getBoard(boardId: number): Promise<Board> {
  return apiRequest<Board>(`/api/boards/${boardId}`)
}

export function createBoard(name: string): Promise<Board> {
  return apiRequest<Board>('/api/boards', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}
