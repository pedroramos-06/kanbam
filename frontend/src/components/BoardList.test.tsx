import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BoardSummary } from '../api/types'
import BoardList from './BoardList'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

function renderBoardList(onSelectBoard = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <BoardList onSelectBoard={onSelectBoard} />
    </QueryClientProvider>,
  )
}

const owner = { id: 1, username: 'pedro', displayName: 'Pedro', avatarUrl: null }
const productBoard: BoardSummary = { id: 1, name: 'Product', sortMode: 'custom', role: 'owner', owner }
const personalBoard: BoardSummary = { id: 2, name: 'Personal', sortMode: 'date', role: 'owner', owner }

describe('BoardList', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('lists the boards returned by GET /api/boards', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, [productBoard, personalBoard]))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardList()

    expect(await screen.findByText('Product')).toBeInTheDocument()
    expect(screen.getByText('Personal')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/boards')
  })

  it('opens a board when its row is selected', async () => {
    const onSelectBoard = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, [productBoard])))

    renderBoardList(onSelectBoard)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))

    expect(onSelectBoard).toHaveBeenCalledWith(1)
  })

  it('creates a board with the trimmed name and shows it in the list', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, []))
      .mockResolvedValueOnce(
        jsonResponse(201, { id: 3, name: 'New board', sortMode: 'custom', columns: [] }),
      )
      .mockResolvedValueOnce(jsonResponse(200, [{ id: 3, name: 'New board', sortMode: 'custom' }]))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardList()

    expect(await screen.findByText('No boards yet.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Board name'), { target: { value: '  New board  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }))

    expect(await screen.findByText('New board')).toBeInTheDocument()

    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/boards')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ name: 'New board' }))
  })

  it('shows the server message inline when creation is rejected', async () => {
    const message = 'name must not be blank'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, []))
      .mockResolvedValueOnce(
        jsonResponse(400, { status: 400, code: 'VALIDATION_FAILED', message }),
      )
    vi.stubGlobal('fetch', fetchMock)

    renderBoardList()

    expect(await screen.findByText('No boards yet.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Board name'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  it('shows the error when the board list cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    renderBoardList()

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to fetch')
  })

  it('shows a generic message when creating a board fails without a server error body', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, []))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    vi.stubGlobal('fetch', fetchMock)

    renderBoardList()

    expect(await screen.findByText('No boards yet.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Board name'), { target: { value: 'New board' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not create the board.')
  })
})
