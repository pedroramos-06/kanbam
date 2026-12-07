import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as unknown as Response
}

const board = {
  id: 1,
  name: 'Product',
  sortMode: 'custom',
  columns: [{ id: 10, name: 'To Do', wipLimit: 10, cards: [] }],
}

describe('App', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('renders the application heading and the board list', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([])))

    render(<App />)

    expect(screen.getByRole('heading', { name: 'Kanban' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
  })

  it('opens the board view when a board is selected', async () => {
    const fetchMock = vi.fn().mockImplementation((path: string) =>
      Promise.resolve(
        jsonResponse(
          path === '/api/boards'
            ? [{ id: board.id, name: board.name, sortMode: board.sortMode }]
            : board,
        ),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))

    expect(await screen.findByRole('heading', { name: 'Product' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/boards/1', expect.anything())
  })

  it('returns to the board list when Back to boards is selected', async () => {
    const fetchMock = vi.fn().mockImplementation((path: string) =>
      Promise.resolve(
        jsonResponse(
          path === '/api/boards'
            ? [{ id: board.id, name: board.name, sortMode: board.sortMode }]
            : board,
        ),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))
    await screen.findByRole('heading', { name: 'Product' })

    fireEvent.click(screen.getByRole('button', { name: 'Back to boards' }))

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
  })
})
