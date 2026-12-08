import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BoardColumn } from '../../api/types'
import ColumnFormDialog from './ColumnFormDialog'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

interface RenderOptions {
  column?: BoardColumn
}

function renderDialog(options: RenderOptions = {}) {
  const onOpenChange = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0 },
      mutations: { retry: false },
    },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <ColumnFormDialog
        boardId={1}
        column={options.column}
        open
        onOpenChange={onOpenChange}
      />
    </QueryClientProvider>,
  )

  return { onOpenChange }
}

const savedColumn: BoardColumn = {
  id: 11,
  name: 'Blocked',
  wipLimit: 5,
  cards: [],
}

describe('ColumnFormDialog', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('creates a column with the name and integer limit from the form', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, savedColumn))
    vi.stubGlobal('fetch', fetchMock)

    const { onOpenChange } = renderDialog()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Blocked' } })
    fireEvent.change(screen.getByLabelText('WIP limit'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create column' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/boards/1/columns')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ name: 'Blocked', wipLimit: 5 })
  })

  it('edits a column through PATCH with its current values', async () => {
    const existing: BoardColumn = {
      id: 12,
      name: 'In Progress',
      wipLimit: 3,
      cards: [],
    }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, existing))
    vi.stubGlobal('fetch', fetchMock)

    const { onOpenChange } = renderDialog({ column: existing })

    expect(screen.getByLabelText('Name')).toHaveValue('In Progress')
    expect(screen.getByLabelText('WIP limit')).toHaveValue(3)

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Doing' } })
    fireEvent.change(screen.getByLabelText('WIP limit'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/columns/12')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ name: 'Doing', wipLimit: 4 })
  })

  it('shows the server message and keeps the dialog open when the limit is below the count', async () => {
    const message = "Column 'In Progress' holds 3 cards; the WIP limit cannot be lower than 3."
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(409, {
        status: 409,
        code: 'LIMIT_BELOW_CARD_COUNT',
        message,
        columnId: 11,
        limit: 2,
        count: 3,
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const { onOpenChange } = renderDialog({
      column: { id: 11, name: 'In Progress', wipLimit: 3, cards: [] },
    })

    fireEvent.change(screen.getByLabelText('WIP limit'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('refuses a limit that is not a whole number between 1 and 99 before calling the server', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderDialog()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Blocked' } })
    fireEvent.change(screen.getByLabelText('WIP limit'), { target: { value: '1.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create column' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'WIP limit must be a whole number between 1 and 99.',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('requires a name and a limit in the form', () => {
    vi.stubGlobal('fetch', vi.fn())

    renderDialog()

    expect(screen.getByLabelText('Name')).toBeRequired()
    expect(screen.getByLabelText('WIP limit')).toBeRequired()
    expect(screen.getByLabelText('WIP limit')).toHaveAttribute('type', 'number')
  })
})
