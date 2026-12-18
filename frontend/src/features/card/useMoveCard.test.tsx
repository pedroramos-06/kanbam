import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { boardQueryKey, getBoard } from '../../api/boards'
import type { Board } from '../../api/types'
import { Toaster } from '../../components/ui/sonner'
import { useMoveCard } from './useMoveCard'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

const board: Board = {
  id: 1,
  name: 'Product',
  sortMode: 'custom',
  role: 'owner',
  owner: { id: 1, username: 'pedro', displayName: 'Pedro', avatarUrl: null },
  columns: [
    {
      id: 11,
      name: 'In Progress',
      wipLimit: 3,
      cards: [
        { id: 1, title: 'Write tests', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
      ],
    },
    {
      id: 12,
      name: 'Done',
      wipLimit: 2,
      cards: [
        { id: 4, title: 'Set up project', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
        { id: 2, title: 'Ship feature', description: null, dueDate: null, priority: 'high', position: 1, assignee: null },
      ],
    },
  ],
}

// What the server holds after a successful move: card 1 lands in Done at the
// requested index.
const movedBoard: Board = {
  ...board,
  columns: board.columns.map((column) =>
    column.id === 11
      ? { ...column, cards: [] }
      : {
          ...column,
          cards: [
            { id: 4, title: 'Set up project', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
            { id: 1, title: 'Write tests', description: null, dueDate: null, priority: 'medium', position: 1, assignee: null },
            { id: 2, title: 'Ship feature', description: null, dueDate: null, priority: 'high', position: 2, assignee: null },
          ],
        },
  ),
}

// What the server holds after a failed move: the card is still in its source
// column, and another tab has changed the board in the meantime.
const resyncedBoard: Board = {
  ...board,
  columns: board.columns.map((column) =>
    column.id === 12
      ? {
          ...column,
          cards: [
            ...column.cards,
            { id: 9, title: 'Filled elsewhere', description: null, dueDate: null, priority: 'low', position: 2, assignee: null },
          ],
        }
      : column,
  ),
}

function setup(seed?: Board, onOutcome?: (message: string) => void) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  // The board view registers this query; the seeded entry carries the same
  // query function so a re-sync can refetch it.
  queryClient.setQueryDefaults(boardQueryKey(1), { queryFn: () => getBoard(1) })
  if (seed) {
    queryClient.setQueryData(boardQueryKey(1), seed)
  }
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  )
  const hook = renderHook(() => useMoveCard(1, onOutcome), { wrapper })

  return { queryClient, ...hook }
}

async function expectToast(message: string) {
  const notifications = await screen.findByRole('region', { name: /Notifications/ })
  const text = await within(notifications).findByText(message)
  expect(text).toBeInTheDocument()
  // The refusal must read as an error, not a success: the icon is the
  // non-text signal that the move did not happen.
  expect(text.closest('[data-sonner-toast]')).toHaveAttribute('data-type', 'error')
}

function boardFetches(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1')
}

describe('useMoveCard', () => {
  afterEach(() => {
    cleanup()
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

  it('announces the server-confirmed landing spot after a move', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, movedBoard))
    vi.stubGlobal('fetch', fetchMock)
    const outcomes: string[] = []

    const { result } = setup(undefined, (message) => outcomes.push(message))

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 1 })
    })

    await waitFor(() =>
      expect(outcomes.at(-1)).toBe('Moved to Done, position 2 of 3.'),
    )
    // The previous outcome is cleared before the request, so an identical
    // message on a later move is announced again.
    expect(outcomes[0]).toBe('')
  })

  it('announces completion when the returned board no longer holds the card', async () => {
    const boardWithoutCard: Board = {
      ...movedBoard,
      columns: movedBoard.columns.map((column) => ({
        ...column,
        cards: column.cards.filter((card) => card.id !== 1),
      })),
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, boardWithoutCard)))
    const outcomes: string[] = []

    const { result } = setup(undefined, (message) => outcomes.push(message))

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 1 })
    })

    await waitFor(() => expect(outcomes.at(-1)).toBe('Move complete.'))
  })

  it('announces the refusal the server returned', async () => {
    const message = "Column 'Done' is full (2/2)."
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(409, {
          status: 409,
          code: 'WIP_LIMIT_EXCEEDED',
          message,
          columnId: 12,
          limit: 2,
          count: 2,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, resyncedBoard))
    vi.stubGlobal('fetch', fetchMock)
    const outcomes: string[] = []

    const { result } = setup(board, (outcome) => outcomes.push(outcome))

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 0 })
    })

    await waitFor(() =>
      expect(outcomes.at(-1)).toBe(`Move refused: ${message}`),
    )
  })

  it('shows the WIP message and re-syncs when the target column is full', async () => {
    const message = "Column 'Done' is full (2/2)."
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(409, {
          status: 409,
          code: 'WIP_LIMIT_EXCEEDED',
          message,
          columnId: 12,
          limit: 2,
          count: 2,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, resyncedBoard))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient, result } = setup(board)

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 0 })
    })

    await expectToast(message)
    await waitFor(() =>
      expect(queryClient.getQueryData(boardQueryKey(1))).toEqual(resyncedBoard),
    )

    // The card is back where it started, from the server's board.
    const cached = queryClient.getQueryData<Board>(boardQueryKey(1))
    const source = cached?.columns.find((column) => column.id === 11)
    expect(source?.cards.map((card) => card.id)).toEqual([1])
    expect(source?.cards[0]?.position).toBe(0)
    expect(boardFetches(fetchMock)).toHaveLength(1)
  })

  it('shows the stale-tab NOT_FOUND message and re-syncs', async () => {
    const message = 'Card 1 not found'
    const boardWithoutCard: Board = {
      ...board,
      columns: board.columns.map((column) => ({
        ...column,
        cards: column.cards.filter((card) => card.id !== 1),
      })),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(404, { status: 404, code: 'NOT_FOUND', message }),
      )
      .mockResolvedValueOnce(jsonResponse(200, boardWithoutCard))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient, result } = setup(board)

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 0 })
    })

    await expectToast(message)
    await waitFor(() =>
      expect(queryClient.getQueryData(boardQueryKey(1))).toEqual(boardWithoutCard),
    )
    expect(boardFetches(fetchMock)).toHaveLength(1)
  })

  it('shows the sorted-mode message and re-syncs', async () => {
    const message = 'Reordering is not allowed while the board is sorted'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(409, {
          status: 409,
          code: 'REORDER_NOT_ALLOWED_WHILE_SORTED',
          message,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, resyncedBoard))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient, result } = setup(board)

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 11, targetIndex: 0 })
    })

    await expectToast(message)
    await waitFor(() =>
      expect(queryClient.getQueryData(boardQueryKey(1))).toEqual(resyncedBoard),
    )
    expect(boardFetches(fetchMock)).toHaveLength(1)
  })

  it('shows the validation message and re-syncs on a 400', async () => {
    const message = 'targetIndex must be between 0 and 2'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(400, { status: 400, code: 'VALIDATION_FAILED', message }),
      )
      .mockResolvedValueOnce(jsonResponse(200, resyncedBoard))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient, result } = setup(board)

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 99 })
    })

    await expectToast(message)
    await waitFor(() =>
      expect(queryClient.getQueryData(boardQueryKey(1))).toEqual(resyncedBoard),
    )
    expect(boardFetches(fetchMock)).toHaveLength(1)
  })

  it('shows the fallback message and re-syncs when the request fails', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse(200, resyncedBoard))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient, result } = setup(board)

    act(() => {
      result.current.move({ cardId: 1, targetColumnId: 12, targetIndex: 0 })
    })

    await expectToast('Could not move the card.')
    await waitFor(() =>
      expect(queryClient.getQueryData(boardQueryKey(1))).toEqual(resyncedBoard),
    )
    expect(boardFetches(fetchMock)).toHaveLength(1)
  })
})
