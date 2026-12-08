import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { boardQueryKey } from '../../api/boards'
import type { Board } from '../../api/types'
import { useMoveCard } from './useMoveCard'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

const movedBoard: Board = {
  id: 1,
  name: 'Product',
  sortMode: 'custom',
  columns: [
    {
      id: 11,
      name: 'In Progress',
      wipLimit: 3,
      cards: [
        { id: 2, title: 'Ship feature', description: null, dueDate: null, priority: 'high', position: 0 },
      ],
    },
    {
      id: 12,
      name: 'Done',
      wipLimit: 2,
      cards: [
        { id: 4, title: 'Set up project', description: null, dueDate: null, priority: 'medium', position: 0 },
        { id: 1, title: 'Write tests', description: null, dueDate: null, priority: 'medium', position: 1 },
      ],
    },
  ],
}

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const hook = renderHook(() => useMoveCard(1), { wrapper })

  return { queryClient, ...hook }
}

describe('useMoveCard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts the move and shows the board the server returns', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, movedBoard))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient, result } = setup()

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 1 })
    })

    await waitFor(() =>
      expect(queryClient.getQueryData(boardQueryKey(1))).toEqual(movedBoard),
    )

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/cards/1/move')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ targetColumnId: 12, targetIndex: 1 }))
  })
})
