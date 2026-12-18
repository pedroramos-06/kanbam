import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { boardQueryKey, getBoard } from '../../api/boards'
import type { Board, Card } from '../../api/types'
import { Toaster } from '../../components/ui/sonner'
import CardFormDialog from './CardFormDialog'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

interface RenderOptions {
  card?: Card
  columnName?: string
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
      <CardFormDialog
        boardId={1}
        columnId={11}
        columnName={options.columnName}
        card={options.card}
        open
        onOpenChange={onOpenChange}
      />
      <Toaster />
    </QueryClientProvider>,
  )

  return { onOpenChange, queryClient }
}

const savedCard: Card = {
  id: 9,
  title: 'Write spec',
  description: null,
  dueDate: null,
  priority: 'medium',
  position: 0,
  assignee: null,
}

describe('CardFormDialog', () => {
  beforeEach(() => {
    // Radix Select asks the browser for pointer capture and measures with
    // ResizeObserver; jsdom implements neither.
    Element.prototype.hasPointerCapture = vi.fn()
    Element.prototype.releasePointerCapture = vi.fn()
    Element.prototype.scrollIntoView = vi.fn()
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('names the target column when creating a card', () => {
    renderDialog({ columnName: 'In Progress' })

    expect(screen.getByText('Add a card to In Progress.')).toBeInTheDocument()
  })

  it('creates a card with the form values and closes on success', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, savedCard))
    vi.stubGlobal('fetch', fetchMock)

    const { onOpenChange } = renderDialog()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Write spec' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create card' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/columns/11/cards')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'Write spec',
      description: null,
      dueDate: null,
      priority: 'medium',
    })
  })

  it('defaults a new card to medium priority', () => {
    vi.stubGlobal('fetch', vi.fn())

    renderDialog()

    expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveTextContent('medium')
  })

  it('shows the server message inline when validation fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(400, {
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'title must be between 1 and 120 characters',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const { onOpenChange } = renderDialog()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create card' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'title must be between 1 and 120 characters',
    )
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('keeps the dialog and the typed card open when the column filled up', async () => {
    const message = 'Column "In Progress" is full (3/3)'
    const board: Board = {
      id: 1,
      name: 'Product',
      sortMode: 'custom',
      role: 'owner',
      owner: { id: 1, username: 'pedro', displayName: 'Pedro', avatarUrl: null },
      columns: [{ id: 11, name: 'In Progress', wipLimit: 3, cards: [] }],
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(409, {
          status: 409,
          code: 'WIP_LIMIT_EXCEEDED',
          message,
          columnId: 11,
          limit: 3,
          count: 3,
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, board))
    vi.stubGlobal('fetch', fetchMock)

    const { onOpenChange, queryClient } = renderDialog({ columnName: 'In Progress' })
    // A cached board query, like the one the board view mounts, gives the
    // re-sync something to refetch.
    queryClient.setQueryDefaults(boardQueryKey(1), { queryFn: () => getBoard(1) })
    queryClient.setQueryData(boardQueryKey(1), board)

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Fourth card' } })
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'The work is not thrown away.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create card' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    // The server refused the card; it did not refuse the user's work.
    expect(screen.getByLabelText('Title')).toHaveValue('Fourth card')
    expect(screen.getByLabelText('Description')).toHaveValue('The work is not thrown away.')
    expect(onOpenChange).not.toHaveBeenCalledWith(false)

    // The board behind the dialog re-syncs from the server.
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/boards/1'),
    )
  })

  it('sends the priority chosen in the select', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, savedCard))
    vi.stubGlobal('fetch', fetchMock)

    renderDialog()

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Urgent work' } })
    fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Priority' }), {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse',
    })
    fireEvent.click(await screen.findByRole('option', { name: 'urgent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create card' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string).priority).toBe('urgent')
  })

  it('edits an existing card through PATCH with its current values', async () => {
    const existing: Card = {
      id: 5,
      title: 'Old title',
      description: 'Old description',
      dueDate: '2026-12-20',
      priority: 'high',
      position: 2,
      assignee: null,
    }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, existing))
    vi.stubGlobal('fetch', fetchMock)

    const { onOpenChange } = renderDialog({ card: existing })

    expect(screen.getByLabelText('Title')).toHaveValue('Old title')
    expect(screen.getByRole('combobox', { name: 'Priority' })).toHaveTextContent('high')

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New title' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/cards/5')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'New title',
      description: 'Old description',
      dueDate: '2026-12-20',
      priority: 'high',
    })
  })

  it('returns focus to the control that opened it', async () => {
    vi.stubGlobal('fetch', vi.fn())

    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open card form
          </button>
          <CardFormDialog
            boardId={1}
            columnId={11}
            open={open}
            onOpenChange={setOpen}
          />
        </>
      )
    }

    render(
      <QueryClientProvider client={new QueryClient()}>
        <Harness />
      </QueryClientProvider>,
    )

    const trigger = screen.getByRole('button', { name: 'Open card form' })
    trigger.focus()
    fireEvent.click(trigger)
    await screen.findByRole('dialog', { name: 'New card' })

    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('moves focus into the dialog and closes on Escape', async () => {
    vi.stubGlobal('fetch', vi.fn())

    const { onOpenChange } = renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'New card' })
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('traps focus inside the dialog when focus tries to leave', async () => {
    vi.stubGlobal('fetch', vi.fn())

    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: 'New card' })
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

    const outside = document.createElement('button')
    outside.type = 'button'
    outside.textContent = 'Outside the dialog'
    document.body.append(outside)

    try {
      outside.focus()

      await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
      expect(outside).not.toHaveFocus()
    } finally {
      outside.remove()
    }
  })
})
