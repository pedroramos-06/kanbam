import { DndContext } from '@dnd-kit/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BoardColumn, SortMode } from '../api/types'
import Column from './Column'
import { Toaster } from './ui/sonner'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

function renderColumn(
  column: BoardColumn,
  props: {
    sortMode?: SortMode
    dropIndex?: number
    dragDisabled?: boolean
    concealedCardId?: number | null
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0 },
      mutations: { retry: false },
    },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <DndContext>
        <Column boardId={1} column={column} {...props} sortMode={props.sortMode ?? 'custom'} />
      </DndContext>
      <Toaster />
    </QueryClientProvider>,
  )
}

const fullColumn: BoardColumn = {
  id: 11,
  name: 'In Progress',
  wipLimit: 3,
  cards: [
    { id: 1, title: 'Write tests', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
    { id: 2, title: 'Ship feature', description: null, dueDate: null, priority: 'high', position: 1, assignee: null },
    { id: 3, title: 'Review diff', description: null, dueDate: null, priority: 'low', position: 2, assignee: null },
  ],
}

describe('Column', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows the insertion line above the card at the preview index', () => {
    renderColumn(fullColumn, { dropIndex: 1 })

    const target = screen.getByRole('article', { name: 'Ship feature' }).closest('li')
    expect(target?.querySelector('[data-drop-line]')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-drop-line]')).toHaveLength(1)
  })

  it('shows the insertion line below the last card for the bottom index', () => {
    renderColumn(fullColumn, { dropIndex: 3 })

    const last = screen.getByRole('article', { name: 'Review diff' }).closest('li')
    expect(last?.querySelector('[data-drop-line]')).toBeInTheDocument()
  })

  it('shows a dashed slot for an empty target column', () => {
    renderColumn({ id: 13, name: 'To Do', wipLimit: 10, cards: [] }, { dropIndex: 0 })

    expect(document.querySelector('[data-drop-line]')).toBeInTheDocument()
  })

  it('reads the fill out in words for assistive tech', () => {
    renderColumn(fullColumn)

    expect(screen.getByText('3 of 3 cards')).toBeInTheDocument()
  })

  it('marks the column as the drop target without relying on colour alone', () => {
    renderColumn(fullColumn, { dropIndex: 0 })

    expect(screen.getByRole('region', { name: 'In Progress' })).toHaveAttribute(
      'data-drop-target',
      'true',
    )
  })

  it('disables the drag handles while a move is in flight', () => {
    renderColumn(fullColumn, { dragDisabled: true })

    expect(screen.getByRole('button', { name: 'Drag Write tests' })).toBeDisabled()
  })

  it('hides the card that is settling into place', () => {
    renderColumn(fullColumn, { concealedCardId: 2 })

    expect(screen.getByText('Ship feature').closest('article')).not.toBeVisible()
    expect(screen.getByText('Write tests').closest('article')).toBeVisible()
  })

  it('states how many cards a column delete will remove', async () => {
    vi.stubGlobal('fetch', vi.fn())

    renderColumn(fullColumn)

    fireEvent.click(screen.getByRole('button', { name: 'Delete column' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete column?' })
    expect(within(dialog).getByText(/3 cards/)).toBeInTheDocument()
    expect(within(dialog).getByText(/cannot be undone/)).toBeInTheDocument()
  })

  it('uses the singular when the column holds one card', async () => {
    vi.stubGlobal('fetch', vi.fn())

    renderColumn({
      ...fullColumn,
      cards: [
        { id: 1, title: 'Only card', description: null, dueDate: null, priority: 'medium', position: 0, assignee: null },
      ],
    })

    fireEvent.click(screen.getByRole('button', { name: 'Delete column' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete column?' })
    expect(within(dialog).getByText(/1 card\./)).toBeInTheDocument()
  })

  it('sends no request when the delete is cancelled', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderColumn(fullColumn)

    fireEvent.click(screen.getByRole('button', { name: 'Delete column' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete column?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deletes the column after confirmation and closes the dialog', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(204, undefined))
    vi.stubGlobal('fetch', fetchMock)

    renderColumn(fullColumn)

    fireEvent.click(screen.getByRole('button', { name: 'Delete column' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete column?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete column' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/columns/11')
    expect(init.method).toBe('DELETE')
  })

  it('opens the edit dialog with the column values', async () => {
    vi.stubGlobal('fetch', vi.fn())

    renderColumn(fullColumn)

    fireEvent.click(screen.getByRole('button', { name: 'Edit column' }))

    const dialog = await screen.findByRole('dialog', { name: 'Edit column' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('In Progress')
    expect(within(dialog).getByLabelText('WIP limit')).toHaveValue(3)
  })

  it('shows the server message and closes when the column is already gone', async () => {
    const message = 'Column 11 not found'
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(404, { status: 404, code: 'NOT_FOUND', message }),
    )
    vi.stubGlobal('fetch', fetchMock)

    renderColumn(fullColumn)

    fireEvent.click(screen.getByRole('button', { name: 'Delete column' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete column?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete column' }))

    const notifications = await screen.findByRole('region', { name: /Notifications/ })
    expect(await within(notifications).findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })
})
