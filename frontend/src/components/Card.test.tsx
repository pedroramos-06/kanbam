import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Card as CardData } from '../api/types'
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
    ...overrides,
  }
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
  })

  it('renders the title', () => {
    render(<Card card={card()} />)

    expect(screen.getByText('Write tests')).toBeInTheDocument()
  })

  it('names the card after its title for assistive tech', () => {
    render(<Card card={card()} />)

    expect(screen.getByRole('article', { name: 'Write tests' })).toBeInTheDocument()
  })

  it.each(['low', 'medium', 'high', 'urgent'] as const)(
    'renders the %s priority as a badge with its own dot colour',
    (priority) => {
      render(<Card card={card({ priority })} />)

      const badge = screen.getByText(priority)

      expect(badge).toBeInTheDocument()
      expect(badge.querySelector('span')).toHaveClass(PRIORITY_DOT_CLASS[priority])
    },
  )

  it('marks a card due yesterday as overdue with text, not colour alone', () => {
    render(<Card card={card({ dueDate: '2026-12-07' })} />)

    expect(screen.getByText(/overdue/i)).toBeInTheDocument()
    expect(screen.getByText(/2026-12-07/)).toBeInTheDocument()
  })

  it('does not mark a card due today as overdue', () => {
    render(<Card card={card({ dueDate: '2026-12-08' })} />)

    expect(screen.queryByText(/overdue/i)).not.toBeInTheDocument()
    expect(screen.getByText(/2026-12-08/)).toBeInTheDocument()
  })

  it('does not mark a card due tomorrow as overdue', () => {
    render(<Card card={card({ dueDate: '2026-12-09' })} />)

    expect(screen.queryByText(/overdue/i)).not.toBeInTheDocument()
  })

  it('shows no due date when the card has none', () => {
    render(<Card card={card()} />)

    expect(screen.queryByText(/2026-/)).not.toBeInTheDocument()
  })
})
