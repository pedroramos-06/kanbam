import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../../api/types'
import ProfileScreen from './ProfileScreen'

const user: User = {
  id: 7,
  username: 'pedro',
  displayName: 'Pedro Ramos',
  avatarUrl: null,
}

describe('ProfileScreen', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows the display name, username, initials and labelled back control', () => {
    const onBack = vi.fn()
    render(<ProfileScreen user={user} onBack={onBack} />)

    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Profile' })).toHaveFocus()
    expect(screen.getByText('Pedro Ramos')).toBeInTheDocument()
    expect(screen.getByText('@pedro')).toBeInTheDocument()
    expect(screen.getByText('PR')).toBeInTheDocument()

    const back = screen.getByRole('button', { name: 'Back to boards' })
    expect(back).toHaveTextContent('Back to boards')
    fireEvent.click(back)
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('uses a placeholder when the name is blank', () => {
    render(
      <ProfileScreen
        user={{ ...user, displayName: '   ', username: '   ' }}
        onBack={vi.fn()}
      />,
    )

    expect(screen.getByText('?')).toBeInTheDocument()
  })

  it('shows the uploaded avatar image when present', () => {
    render(
      <ProfileScreen
        user={{ ...user, avatarUrl: '/api/users/7/avatar' }}
        onBack={vi.fn()}
      />,
    )

    expect(document.querySelector('img')).toHaveAttribute('src', '/api/users/7/avatar')
  })

  it('keeps a long display name fully visible', () => {
    const longName = 'Maximiliana Alexandra Featherstonehaugh the Third'
    render(<ProfileScreen user={{ ...user, displayName: longName }} onBack={vi.fn()} />)

    expect(screen.getByText(longName)).toBeInTheDocument()
  })
})
