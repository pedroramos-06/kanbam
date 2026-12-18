import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { boardQueryKey, boardsQueryKey, getBoard } from '../api/boards'
import type { Board, BoardSummary } from '../api/types'
import SortSelector from './SortSelector'
import { Toaster } from './ui/sonner'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

const owner = { id: 1, username: 'pedro', displayName: 'Pedro', avatarUrl: null }
const board: Board = {
  id: 1,
  name: 'Product',
  sortMode: 'custom',
  role: 'owner',
  owner,
  columns: [
    {
      id: 11,
      name: 'In Progress',
      wipLimit: 4,
      cards: [
        { id: 1, title: 'Write tests', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
        { id: 2, title: 'Ship feature', description: null, dueDate: null, priority: 'high', position: 1, assignee: null },
      ],
    },
  ],
}

/**
 * Mirrors the board view: the selector reads the stored board from the query
 * cache, so a saved mode is reflected without local state.
 */
function SortSelectorHarness({ initial }: { initial: Board }) {
  const boardQuery = useQuery({
    queryKey: boardQueryKey(initial.id),
    queryFn: () => getBoard(initial.id),
    initialData: initial,
  })

  return <SortSelector board={boardQuery.data} />
}

function renderSelector(initial: Board = board) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0, staleTime: Infinity } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <SortSelectorHarness initial={initial} />
      <Toaster />
    </QueryClientProvider>,
  )

  return { queryClient }
}

describe('SortSelector', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('offers custom, date and priority with the stored mode selected', () => {
    renderSelector({ ...board, sortMode: 'priority' })

    const group = screen.getByRole('radiogroup', { name: 'Sort cards' })

    expect(within(group).getAllByRole('radio')).toHaveLength(3)
    expect(within(group).getByRole('radio', { name: 'Custom' })).not.toBeChecked()
    expect(within(group).getByRole('radio', { name: 'Date' })).not.toBeChecked()
    expect(within(group).getByRole('radio', { name: 'Priority' })).toBeChecked()
  })

  it('saves the chosen mode through the API and reflects the server response', async () => {
    const saved: Board = { ...board, sortMode: 'date' }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, saved))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient } = renderSelector()

    fireEvent.click(screen.getByRole('radio', { name: 'Date' }))

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Date' })).toBeChecked())
    expect(screen.getByRole('radio', { name: 'Custom' })).not.toBeChecked()

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
    )
    expect(patchCall?.[0]).toBe('/api/boards/1')
    expect(JSON.parse((patchCall?.[1] as RequestInit).body as string)).toEqual({
      sortMode: 'date',
    })
    expect(queryClient.getQueryData<Board>(boardQueryKey(1))?.sortMode).toBe('date')
  })

  it('sends nothing when the selected mode is clicked again', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderSelector()

    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }))

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends one request when another mode is clicked while the first is in flight', async () => {
    let resolveFirst: (response: Response) => void = () => {}
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve
    })
    const saved: Board = { ...board, sortMode: 'date' }
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(first)
      .mockResolvedValue(jsonResponse(200, saved))
    vi.stubGlobal('fetch', fetchMock)

    renderSelector()

    fireEvent.click(screen.getByRole('radio', { name: 'Date' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('radio', { name: 'Priority' }))
    // Let a would-be second mutation start before asserting it never did.
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    resolveFirst(jsonResponse(200, saved))
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Date' })).toBeChecked())
  })

  it('updates the cached board summary without a second request', async () => {
    const saved: Board = { ...board, sortMode: 'date' }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, saved))
    vi.stubGlobal('fetch', fetchMock)

    const { queryClient } = renderSelector()
    queryClient.setQueryData<BoardSummary[]>(boardsQueryKey, [
      { id: 1, name: 'Product', sortMode: 'custom', role: 'owner', owner },
    ])

    fireEvent.click(screen.getByRole('radio', { name: 'Date' }))

    await waitFor(() =>
      expect(queryClient.getQueryData<BoardSummary[]>(boardsQueryKey)).toEqual([
        { id: 1, name: 'Product', sortMode: 'date', role: 'owner', owner },
      ]),
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shows the server message and re-syncs when the mode is rejected', async () => {
    const message = 'Board 1 not found'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(404, { status: 404, code: 'NOT_FOUND', message }))
      .mockResolvedValueOnce(jsonResponse(200, board))
    vi.stubGlobal('fetch', fetchMock)

    renderSelector()

    fireEvent.click(screen.getByRole('radio', { name: 'Priority' }))

    const notifications = await screen.findByRole('region', { name: /Notifications/ })
    expect(await within(notifications).findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/boards/1')
    expect(screen.getByRole('radio', { name: 'Custom' })).toBeChecked()
  })
})
