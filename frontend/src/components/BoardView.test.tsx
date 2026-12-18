import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { boardQueryKey } from '../api/boards'
import type { Board } from '../api/types'
import BoardView from './BoardView'
import { Toaster } from './ui/sonner'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

function renderBoardView(boardId = 1, onBack = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <BoardView boardId={boardId} onBack={onBack} />
      <Toaster />
    </QueryClientProvider>,
  )

  return { onBack, queryClient }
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
      wipLimit: 4,
      // Positions are deliberately out of array order: the view must show the
      // server's order and never sort on the client.
      cards: [
        { id: 1, title: 'Write tests', description: null, dueDate: null, priority: 'medium', position: 2, assignee: null },
        { id: 2, title: 'Ship feature', description: null, dueDate: null, priority: 'high', position: 0, assignee: null },
        { id: 3, title: 'Review diff', description: null, dueDate: null, priority: 'low', position: 1, assignee: null },
      ],
    },
    {
      id: 12,
      name: 'Done',
      wipLimit: 2,
      cards: [
        { id: 4, title: 'Set up project', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
        { id: 5, title: 'Design tokens', description: null, dueDate: null, priority: 'medium', position: 1, assignee: null },
      ],
    },
    { id: 13, name: 'To Do', wipLimit: 10, cards: [] },
  ],
}

describe('BoardView', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows each column fill as count/limit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    expect(await screen.findByText('3/4')).toBeInTheDocument()
    expect(screen.getByText('2/2')).toBeInTheDocument()
    expect(screen.getByText('0/10')).toBeInTheDocument()
  })

  it('fills one meter segment per card and never more', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    const segments = Array.from(inProgress.querySelectorAll('[data-filled]'))

    expect(segments).toHaveLength(4)
    const filled = segments.filter((segment) => segment.getAttribute('data-filled') === 'true')
    expect(filled).toHaveLength(3)
  })

  it('caps the meter at sixteen segments and keeps the fill proportional', async () => {
    const cards = (n: number): Board['columns'][number]['cards'] =>
      Array.from({ length: n }, (_, index) => ({
        id: 100 + index,
        title: `Card ${index + 1}`,
        description: null,
        dueDate: null,
        priority: 'medium',
        position: index,
        assignee: null,
      }))

    const wideBoard: Board = {
      id: 2,
      name: 'Wide limits',
      sortMode: 'custom',
      role: 'owner',
      owner: { id: 1, username: 'pedro', displayName: 'Pedro', avatarUrl: null },
      columns: [
        { id: 21, name: 'Empty', wipLimit: 99, cards: [] },
        { id: 22, name: 'Single', wipLimit: 99, cards: cards(1) },
        { id: 23, name: 'Packed', wipLimit: 99, cards: cards(99) },
      ],
    }

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, wideBoard)))

    renderBoardView(2)

    await screen.findByText('0/99')

    const segmentsOf = (name: string) =>
      Array.from(screen.getByRole('region', { name }).querySelectorAll('[data-filled]'))
    const filledOf = (name: string) =>
      segmentsOf(name).filter((segment) => segment.getAttribute('data-filled') === 'true')

    // 99 slots in one lane would be sub-pixel and would force the lane wider
    // than its share, so the meter draws at most sixteen.
    expect(segmentsOf('Empty')).toHaveLength(16)
    expect(filledOf('Empty')).toHaveLength(0)
    // One card out of 99 rounds to nothing, but a lane holding a card is never
    // drawn as empty.
    expect(filledOf('Single')).toHaveLength(1)
    expect(filledOf('Packed')).toHaveLength(16)
  })

  it('marks a column at its limit as full with text and an accessible icon', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    expect(await screen.findByText('Full')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Column is full' })).toBeInTheDocument()
  })

  it('does not mark a column below its limit as full', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    expect(within(inProgress).queryByText('Full')).not.toBeInTheDocument()
  })

  it('renders columns and cards in exactly the order the server returns', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })

    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'In Progress',
      'Done',
      'To Do',
    ])
    const titles = ['Write tests', 'Ship feature', 'Review diff']
    const articles = within(inProgress).getAllByRole('article')

    expect(articles).toHaveLength(titles.length)
    titles.forEach((title, index) => {
      expect(within(inProgress).getByRole('article', { name: title })).toBe(articles[index])
    })
  })

  it('offers a keyboard-reachable drag handle and instructions for every card', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    expect(await screen.findByRole('button', { name: 'Drag Write tests' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Drag Set up project' })).toBeInTheDocument()
    expect(
      await screen.findByText(/press space or enter/i),
    ).toBeInTheDocument()
  })

  it('opens the new card dialog from a column action', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    fireEvent.click(within(inProgress).getByRole('button', { name: 'New card' }))

    expect(await screen.findByRole('dialog', { name: 'New card' })).toBeInTheDocument()
  })

  it('opens the new column dialog from the board actions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, board)))

    renderBoardView()

    await screen.findByText('3/4')
    fireEvent.click(screen.getByRole('button', { name: 'New column' }))

    expect(await screen.findByRole('dialog', { name: 'New column' })).toBeInTheDocument()
  })

  it('requests the board by id', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, board))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView(7)

    await screen.findByText('3/4')

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/boards/7')
  })

  it('shows a lane-shaped skeleton while the board is being fetched', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))

    renderBoardView()

    expect(screen.getByText('Loading board…')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-lane-skeleton]')).toHaveLength(3)
  })

  it('offers a retry when the board cannot be loaded', async () => {
    const failure = () =>
      jsonResponse(500, { status: 500, code: 'INTERNAL_ERROR', message: 'Boom' })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(failure())
      .mockResolvedValueOnce(failure())
      .mockResolvedValueOnce(failure())
      .mockResolvedValueOnce(jsonResponse(200, board))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    expect(await screen.findByRole('alert')).toHaveTextContent('Boom')
    expect(fetchMock).toHaveBeenCalledTimes(3)

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('3/4')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('shows the server message when the board cannot be loaded, without retrying a 4xx', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(404, { status: 404, code: 'NOT_FOUND', message: 'Board 99 not found' }),
      )
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView(99)

    expect(await screen.findByRole('alert')).toHaveTextContent('Board 99 not found')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries a transient server error before showing it', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(500, { status: 500, code: 'INTERNAL_ERROR', message: 'Boom' }),
      )
      .mockResolvedValueOnce(jsonResponse(200, board))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    expect(await screen.findByText('3/4')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('deletes a card after confirmation and updates the fill from the refetched board', async () => {
    const boardAfterDelete: Board = {
      ...board,
      columns: board.columns.map((column) =>
        column.id === 11
          ? { ...column, cards: column.cards.filter((card) => card.id !== 1) }
          : column,
      ),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(204, undefined))
      .mockResolvedValueOnce(jsonResponse(200, boardAfterDelete))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    fireEvent.click(within(inProgress).getByRole('button', { name: 'Delete Write tests' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete card?' })
    expect(within(dialog).getByText(/Write tests/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete card' }))

    await waitFor(() => expect(screen.getByText('2/4')).toBeInTheDocument())
    expect(screen.queryByText('Write tests')).not.toBeInTheDocument()

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    )
    expect(deleteCall?.[0]).toBe('/api/cards/1')
    const boardCalls = fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1')
    expect(boardCalls).toHaveLength(2)
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 3, name: 'In Progress' }),
      ),
    )
  })

  it('shows the server message and re-syncs when the card is already gone', async () => {
    const message = 'Card 1 not found'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(
        jsonResponse(404, { status: 404, code: 'NOT_FOUND', message }),
      )
      .mockResolvedValueOnce(jsonResponse(200, board))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    fireEvent.click(within(inProgress).getByRole('button', { name: 'Delete Write tests' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete card?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete card' }))

    const notifications = await screen.findByRole('region', { name: /Notifications/ })
    expect(await within(notifications).findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.getByText('Write tests')).toBeInTheDocument()
    const boardCalls = fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1')
    expect(boardCalls).toHaveLength(2)
  })

  it('shows the fallback message and re-syncs when the delete request fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse(200, board))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    fireEvent.click(within(inProgress).getByRole('button', { name: 'Delete Write tests' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete card?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete card' }))

    const notifications = await screen.findByRole('region', { name: /Notifications/ })
    expect(
      await within(notifications).findByText('Could not delete the card.'),
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.getByText('Write tests')).toBeInTheDocument()
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1'),
      ).toHaveLength(2),
    )
  })

  it('creates a column and shows it from the refetched board', async () => {
    const boardAfterCreate: Board = {
      ...board,
      columns: [...board.columns, { id: 14, name: 'Blocked', wipLimit: 5, cards: [] }],
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(201, { id: 14, name: 'Blocked', wipLimit: 5 }))
      .mockResolvedValueOnce(jsonResponse(200, boardAfterCreate))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    await screen.findByText('3/4')
    fireEvent.click(screen.getByRole('button', { name: 'New column' }))

    const dialog = await screen.findByRole('dialog', { name: 'New column' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Blocked' } })
    fireEvent.change(within(dialog).getByLabelText('WIP limit'), { target: { value: '5' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create column' }))

    expect(await screen.findByRole('heading', { level: 3, name: 'Blocked' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const createCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'POST',
    )
    expect(createCall?.[0]).toBe('/api/boards/1/columns')
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1')).toHaveLength(2)
  })

  it('edits a column and shows the new values from the refetched board', async () => {
    const boardAfterEdit: Board = {
      ...board,
      columns: board.columns.map((column) =>
        column.id === 12 ? { ...column, name: 'Finished', wipLimit: 3 } : column,
      ),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(200, { id: 12, name: 'Finished', wipLimit: 3 }))
      .mockResolvedValueOnce(jsonResponse(200, boardAfterEdit))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    const done = await screen.findByRole('region', { name: 'Done' })
    fireEvent.click(within(done).getByRole('button', { name: 'Edit column' }))

    const dialog = await screen.findByRole('dialog', { name: 'Edit column' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Finished' } })
    fireEvent.change(within(dialog).getByLabelText('WIP limit'), { target: { value: '3' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { level: 3, name: 'Finished' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3, name: 'Done' })).not.toBeInTheDocument()
    expect(screen.getByText('2/3')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
    )
    expect(patchCall?.[0]).toBe('/api/columns/12')
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1')).toHaveLength(2)
  })

  it('deletes a column after confirmation and removes it from the refetched board', async () => {
    const boardAfterDelete: Board = {
      ...board,
      columns: board.columns.filter((column) => column.id !== 12),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(204, undefined))
      .mockResolvedValueOnce(jsonResponse(200, boardAfterDelete))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    const done = await screen.findByRole('region', { name: 'Done' })
    fireEvent.click(within(done).getByRole('button', { name: 'Delete column' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete column?' })
    expect(within(dialog).getByText(/2 cards/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete column' }))

    await waitFor(() =>
      expect(screen.queryByRole('heading', { level: 3, name: 'Done' })).not.toBeInTheDocument(),
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    )
    expect(deleteCall?.[0]).toBe('/api/columns/12')
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1')).toHaveLength(2)
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('region', { name: 'Board columns' }),
      ),
    )
  })

  it('puts focus on the lane heading after a card is deleted', async () => {
    const boardAfterDelete: Board = {
      ...board,
      columns: board.columns.map((column) =>
        column.id === 11
          ? { ...column, cards: column.cards.filter((card) => card.id !== 1) }
          : column,
      ),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(204, undefined))
      .mockResolvedValueOnce(jsonResponse(200, boardAfterDelete))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    fireEvent.click(within(inProgress).getByRole('button', { name: 'Delete Write tests' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete card?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete card' }))

    const heading = await screen.findByRole('heading', { level: 3, name: 'In Progress' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('puts focus on the board after a column is deleted', async () => {
    const boardAfterDelete: Board = {
      ...board,
      columns: board.columns.filter((column) => column.id !== 12),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(204, undefined))
      .mockResolvedValueOnce(jsonResponse(200, boardAfterDelete))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    const done = await screen.findByRole('region', { name: 'Done' })
    fireEvent.click(within(done).getByRole('button', { name: 'Delete column' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete column?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete column' }))

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('region', { name: 'Board columns' }),
      ),
    )
  })

  it('renames the board from the header and shows the new name from the refetched board', async () => {
    const renamed: Board = { ...board, name: 'Roadmap' }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(200, renamed))
      .mockResolvedValueOnce(jsonResponse(200, renamed))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    await screen.findByText('3/4')
    fireEvent.click(screen.getByRole('button', { name: 'Rename board' }))

    const dialog = await screen.findByRole('dialog', { name: 'Rename board' })
    fireEvent.change(within(dialog).getByLabelText('Board name'), {
      target: { value: 'Roadmap' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Roadmap' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
    )
    expect(patchCall?.[0]).toBe('/api/boards/1')
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/boards/1')).toHaveLength(3)
  })

  it('deletes the board after confirmation and returns to the board list', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(204, undefined))
    vi.stubGlobal('fetch', fetchMock)

    const { onBack, queryClient } = renderBoardView()

    await screen.findByText('3/4')
    fireEvent.click(screen.getByRole('button', { name: 'Delete board' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete board?' })
    expect(within(dialog).getByText(/5 cards/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete board' }))

    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    )
    expect(deleteCall?.[0]).toBe('/api/boards/1')
    // The deleted board leaves the cache, so a stale list entry cannot flash it
    // back before the server's 404.
    expect(queryClient.getQueryData(boardQueryKey(1))).toBeUndefined()
  })

  it('saves the chosen sort mode and renders the order the server returns', async () => {
    const sorted: Board = {
      ...board,
      sortMode: 'priority',
      columns: board.columns.map((column) => {
        if (column.id !== 11) {
          return column
        }
        // high, medium, low: a valid priority order that also differs from the
        // stored array order and from the position/date order.
        return { ...column, cards: [column.cards[1], column.cards[0], column.cards[2]] }
      }),
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, board))
      .mockResolvedValueOnce(jsonResponse(200, sorted))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardView()

    await screen.findByText('3/4')
    fireEvent.click(screen.getByRole('radio', { name: 'Priority' }))

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Priority' })).toBeChecked())

    const inProgress = screen.getByRole('region', { name: 'In Progress' })
    const titles = within(inProgress)
      .getAllByRole('article')
      .map((article) => article.querySelector('p')?.textContent)
    expect(titles).toEqual(['Ship feature', 'Write tests', 'Review diff'])

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
    )
    expect(patchCall?.[0]).toBe('/api/boards/1')
    expect(JSON.parse((patchCall?.[1] as RequestInit).body as string)).toEqual({
      sortMode: 'priority',
    })
  })
})
