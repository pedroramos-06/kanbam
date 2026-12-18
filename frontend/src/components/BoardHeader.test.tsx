import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { boardQueryKey } from '../api/boards'
import type { Board } from '../api/types'
import BoardHeader from './BoardHeader'
import { Toaster } from './ui/sonner'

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
      wipLimit: 4,
      cards: [
        { id: 1, title: 'Write tests', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
        { id: 2, title: 'Ship feature', description: null, dueDate: null, priority: 'high', position: 1, assignee: null },
        { id: 3, title: 'Review diff', description: null, dueDate: null, priority: 'low', position: 2, assignee: null },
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

function renderHeader(onBack = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <BoardHeader board={board} onBack={onBack} />
      <Toaster />
    </QueryClientProvider>,
  )

  return { onBack, queryClient }
}

describe('BoardHeader', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows the board name and its rename and delete actions', () => {
    renderHeader()

    expect(screen.getByRole('heading', { level: 2, name: 'Product' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rename board' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete board' })).toBeInTheDocument()
  })

  it('offers the board sort selector', () => {
    renderHeader()

    const group = screen.getByRole('radiogroup', { name: 'Sort cards' })

    expect(within(group).getByRole('radio', { name: 'Custom' })).toBeChecked()
    expect(within(group).getByRole('radio', { name: 'Date' })).toBeInTheDocument()
    expect(within(group).getByRole('radio', { name: 'Priority' })).toBeInTheDocument()
  })

  it('renames the board through the API and closes the dialog', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { ...board, name: 'Roadmap' }))
    vi.stubGlobal('fetch', fetchMock)

    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Rename board' }))

    const dialog = await screen.findByRole('dialog', { name: 'Rename board' })
    const input = within(dialog).getByLabelText('Board name')
    expect(input).toHaveValue('Product')

    fireEvent.change(input, { target: { value: '  Roadmap  ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
    )
    expect(patchCall?.[0]).toBe('/api/boards/1')
    expect(JSON.parse((patchCall?.[1] as RequestInit).body as string)).toEqual({ name: 'Roadmap' })
  })

  it('closes without renaming when cancelled', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Rename board' }))
    const dialog = await screen.findByRole('dialog', { name: 'Rename board' })
    fireEvent.change(within(dialog).getByLabelText('Board name'), {
      target: { value: 'Roadmap' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the server message and keeps the dialog open when the rename is rejected', async () => {
    const message = 'Board name must be between 1 and 60 characters'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(400, { status: 400, code: 'VALIDATION_FAILED', message }),
      )
    vi.stubGlobal('fetch', fetchMock)

    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Rename board' }))

    const dialog = await screen.findByRole('dialog', { name: 'Rename board' })
    fireEvent.change(within(dialog).getByLabelText('Board name'), {
      target: { value: 'a'.repeat(61) },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('dialog', { name: 'Rename board' })).toBeInTheDocument()
  })

  it('asks for confirmation before deleting, stating the total card count', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Delete board' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete board?' })
    expect(within(dialog).getByText(/5 cards/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Product/)).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deletes the board and returns to the board list', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(204, undefined))
    vi.stubGlobal('fetch', fetchMock)

    const { onBack } = renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Delete board' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete board?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete board' }))

    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    )
    expect(deleteCall?.[0]).toBe('/api/boards/1')
  })

  it('drops the deleted board from the query cache', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(204, undefined))
    vi.stubGlobal('fetch', fetchMock)

    const { onBack, queryClient } = renderHeader()
    queryClient.setQueryData(boardQueryKey(board.id), board)

    fireEvent.click(screen.getByRole('button', { name: 'Delete board' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete board?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete board' }))

    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1))
    expect(queryClient.getQueryData(boardQueryKey(board.id))).toBeUndefined()
  })

  it('stays open with its actions disabled while the rename is in flight', async () => {
    let settleRename: ((response: Response) => void) | undefined
    const fetchMock = vi.fn().mockReturnValue(
      new Promise<Response>((resolve) => {
        settleRename = resolve
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Rename board' }))

    const dialog = await screen.findByRole('dialog', { name: 'Rename board' })
    fireEvent.change(within(dialog).getByLabelText('Board name'), {
      target: { value: 'Roadmap' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeDisabled(),
    )

    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })

    expect(screen.getByRole('dialog', { name: 'Rename board' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(within(dialog).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()

    settleRename?.(jsonResponse(200, { ...board, name: 'Roadmap' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the server message and stays on the board when the delete is rejected', async () => {
    const message = 'Board 1 not found'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(404, { status: 404, code: 'NOT_FOUND', message }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const { onBack } = renderHeader()

    fireEvent.click(screen.getByRole('button', { name: 'Delete board' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete board?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete board' }))

    const notifications = await screen.findByRole('region', { name: /Notifications/ })
    expect(await within(notifications).findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onBack).not.toHaveBeenCalled()
  })
})
