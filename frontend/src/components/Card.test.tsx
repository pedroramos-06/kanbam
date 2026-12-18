import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Card as CardData } from '../api/types'
import { cardDropId } from '../lib/dropTarget'
import { PRIORITY_DOT_CLASS } from '../lib/priority'
import Card from './Card'

function card(overrides: Partial<CardData> = {}): CardData {
  return {
    id: 1,
    title: 'Write tests',
    description: null,
    dueDate: null,
    priority: 'medium',
    position: 0,
    assignee: null,
    ...overrides,
  }
}

function renderCard(data: CardData, disabled = false, concealed = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <DndContext>
        <SortableContext items={[cardDropId(data.id)]}>
          <Card card={data} boardId={1} columnId={11} disabled={disabled} concealed={concealed} />
        </SortableContext>
      </DndContext>
    </QueryClientProvider>,
  )
}

describe('Card', () => {
  beforeEach(() => {
    // 9am on 8 December 2026, local time.
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 8, 9, 0))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('renders the title', () => {
    renderCard(card())

    expect(screen.getByText('Write tests')).toBeInTheDocument()
  })

  it('names the card after its title for assistive tech', () => {
    renderCard(card())

    expect(screen.getByRole('article', { name: 'Write tests' })).toBeInTheDocument()
  })

  it('names each card action with the card title', () => {
    renderCard(card({ title: 'Write tests' }))

    expect(screen.getByRole('button', { name: 'Edit Write tests' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Write tests' })).toBeInTheDocument()
  })

  it.each(['low', 'medium', 'high', 'urgent'] as const)(
    'renders the %s priority as a badge with its own dot colour',
    (priority) => {
      renderCard(card({ priority }))

      const badge = screen.getByText(priority)

      expect(badge).toBeInTheDocument()
      expect(badge.querySelector('span')).toHaveClass(PRIORITY_DOT_CLASS[priority])
    },
  )

  it('marks a card due yesterday as overdue with text, not colour alone', () => {
    renderCard(card({ dueDate: '2026-12-07' }))

    expect(screen.getByText(/overdue/i)).toBeInTheDocument()
    expect(screen.getByText('Dec 7')).toHaveAttribute('dateTime', '2026-12-07')
  })

  it('does not mark a card due today as overdue', () => {
    renderCard(card({ dueDate: '2026-12-08' }))

    expect(screen.queryByText(/overdue/i)).not.toBeInTheDocument()
    expect(screen.getByText('Dec 8')).toHaveAttribute('dateTime', '2026-12-08')
  })

  it('does not mark a card due tomorrow as overdue', () => {
    renderCard(card({ dueDate: '2026-12-09' }))

    expect(screen.queryByText(/overdue/i)).not.toBeInTheDocument()
    expect(screen.getByText('Dec 9')).toBeInTheDocument()
  })

  it('hands a mouse press on the card body to the drag sensor', () => {
    renderCard(card())

    const article = screen.getByRole('article', { name: 'Write tests' })
    fireEvent.pointerDown(article, { pointerType: 'mouse', button: 0, pointerId: 1 })

    // The press reached dnd-kit rather than being swallowed by the card.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows one clamped line of the description when the card has one', () => {
    renderCard(card({ description: 'Move the last three tickets before Friday.' }))

    expect(screen.getByText('Move the last three tickets before Friday.')).toHaveClass(
      'line-clamp-1',
    )
  })

  it('shows no description line when the card has none', () => {
    renderCard(card())

    expect(document.querySelector('.line-clamp-1')).toBeNull()
  })

  it('shows no due date when the card has none', () => {
    renderCard(card())

    expect(document.querySelector('time')).toBeNull()
  })

  it('renders the keyboard hint outside the lane scroller so it cannot be clipped', () => {
    renderCard(card())

    fireEvent.focus(screen.getByRole('button', { name: 'Drag Write tests' }))

    const hint = screen.getByText(/space to lift/i)
    expect(hint).toBeVisible()
    expect(hint.closest('article')).toBeNull()
    expect(hint.parentElement).toBe(document.body)
  })

  it('shows the keyboard hint when the drag handle is focused', () => {
    renderCard(card())

    const grip = screen.getByRole('button', { name: 'Drag Write tests' })
    const hint = screen.getByText(/space to lift/i)

    expect(hint).not.toBeVisible()

    fireEvent.focus(grip)
    expect(hint).toBeVisible()

    fireEvent.blur(grip)
    expect(hint).not.toBeVisible()
  })

  it('disables the drag handle while a move is in flight', () => {
    renderCard(card(), true)

    expect(screen.getByRole('button', { name: 'Drag Write tests' })).toBeDisabled()
  })

  it('hides the card while the drag overlay settles into its slot', () => {
    renderCard(card(), false, true)

    expect(screen.getByText('Write tests').closest('article')).not.toBeVisible()
  })

  it('opens the edit dialog from the card action', () => {
    // Radix schedules focus work on timers, which the overdue tests freeze.
    vi.useRealTimers()
    renderCard(card({ title: 'Edit me' }))

    fireEvent.click(screen.getByRole('button', { name: 'Edit Edit me' }))

    expect(screen.getByRole('dialog', { name: 'Edit card' })).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('Edit me')
  })

  it('asks for confirmation before deleting a card', () => {
    vi.useRealTimers()
    vi.stubGlobal('fetch', vi.fn())

    renderCard(card({ title: 'Delete me' }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete Delete me' }))

    const dialog = screen.getByRole('alertdialog', { name: 'Delete card?' })
    expect(within(dialog).getByText(/Delete me/)).toBeInTheDocument()
    expect(within(dialog).getByText(/cannot be undone/i)).toBeInTheDocument()
  })

  it('does not delete the card when the confirmation is cancelled', async () => {
    vi.useRealTimers()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderCard(card({ title: 'Keep me' }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete Keep me' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByText('Keep me')).toBeInTheDocument()
  })

  it('keeps the dialog open while the delete request is in flight', async () => {
    vi.useRealTimers()
    let resolveDelete!: (response: Response) => void
    const deleteResponse = new Promise<Response>((resolve) => {
      resolveDelete = resolve
    })
    const fetchMock = vi.fn().mockReturnValue(deleteResponse)
    vi.stubGlobal('fetch', fetchMock)

    renderCard(card({ title: 'Delete me' }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete Delete me' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete card?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete card' }))

    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Delete card' })).toBeDisabled(),
    )
    expect(screen.getByRole('alertdialog', { name: 'Delete card?' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    resolveDelete({ ok: true, status: 204 } as unknown as Response)

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })
})
