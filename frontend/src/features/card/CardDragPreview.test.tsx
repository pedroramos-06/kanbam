import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Card as CardData } from '../../api/types'
import CardDragPreview from './CardDragPreview'

const card: CardData = {
  id: 1,
  title: 'Write tests',
  description: null,
  dueDate: '2026-12-07',
  priority: 'urgent',
  position: 0,
  assignee: null,
}

describe('CardDragPreview', () => {
  beforeEach(() => {
    // 9am on 8 December 2026, local time.
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 8, 9, 0))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the card face while it is being dragged', () => {
    render(<CardDragPreview card={card} />)

    expect(screen.getByText('Write tests')).toBeInTheDocument()
    expect(screen.getByText('urgent')).toBeInTheDocument()
    expect(screen.getByText(/overdue/i)).toBeInTheDocument()
    expect(screen.getByText('Dec 7')).toBeInTheDocument()
  })

  it('takes the width of the card it was lifted from', () => {
    const { container } = render(<CardDragPreview card={card} width={288.5} />)

    const preview = container.firstElementChild
    expect(preview).toHaveStyle({ width: '288.5px' })
  })
})
