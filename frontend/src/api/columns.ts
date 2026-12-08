import { apiRequest } from './client'

export interface ColumnInput {
  name: string
  wipLimit: number
}

/** The column endpoints return the column without its cards. */
export interface ColumnResponse {
  id: number
  name: string
  wipLimit: number
}

export function createColumn(boardId: number, input: ColumnInput): Promise<ColumnResponse> {
  return apiRequest<ColumnResponse>(`/api/boards/${boardId}/columns`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateColumn(columnId: number, input: ColumnInput): Promise<ColumnResponse> {
  return apiRequest<ColumnResponse>(`/api/columns/${columnId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteColumn(columnId: number): Promise<void> {
  return apiRequest<void>(`/api/columns/${columnId}`, { method: 'DELETE' })
}
