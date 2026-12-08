import type { QueryClient } from '@tanstack/react-query'
import { apiRequest } from './client'
import type { Board, BoardSummary, SortMode } from './types'

export const boardsQueryKey = ['boards']

export function boardQueryKey(boardId: number) {
  return ['boards', boardId]
}

/**
 * Refetch the board even when no view is mounted, so a failed mutation that
 * happened after navigating away cannot leave a stale cache behind.
 */
export function resyncBoard(queryClient: QueryClient, boardId: number): Promise<void> {
  return queryClient.invalidateQueries({
    queryKey: boardQueryKey(boardId),
    refetchType: 'all',
  })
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

export function renameBoard(boardId: number, name: string): Promise<Board> {
  return apiRequest<Board>(`/api/boards/${boardId}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  })
}

export function setSortMode(boardId: number, sortMode: SortMode): Promise<Board> {
  return apiRequest<Board>(`/api/boards/${boardId}`, {
    method: 'PATCH',
    body: JSON.stringify({ sortMode }),
  })
}

export function deleteBoard(boardId: number): Promise<void> {
  return apiRequest<void>(`/api/boards/${boardId}`, { method: 'DELETE' })
}
