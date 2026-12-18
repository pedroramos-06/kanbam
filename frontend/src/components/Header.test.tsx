import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../api/types'
import Header from './Header'

const user: User = {
  id: 7,
  username: 'pedro',
  displayName: 'Pedro Ramos',
  avatarUrl: null,
}

function renderHeader(overrides: Partial<Parameters<typeof Header>[0]> = {}) {
  const props = {
    user,
    onOpenProfile: vi.fn(),
    onLogout: vi.fn(),
    loggingOut: false,
    profileActive: false,
    ...overrides,
  }

  render(<Header {...props} />)

  return props
}

describe('Header', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows only the app title and theme control when signed out', () => {
    render(<Header user={null} />)

    expect(screen.getByRole('heading', { name: 'Kanban' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Theme' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Profile/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })

  it('shows the display name, initials avatar, profile control and logout', () => {
    const props = renderHeader()

    expect(screen.getByText('Pedro Ramos')).toBeInTheDocument()
    expect(screen.getByText('PR')).toBeInTheDocument()
    const profile = screen.getByRole('button', { name: 'Profile: Pedro Ramos' })
    expect(profile).toBeInTheDocument()
    expect(profile).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()

    fireEvent.click(profile)
    expect(props.onOpenProfile).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(props.onLogout).toHaveBeenCalledTimes(1)
  })

  it('marks the profile control as current while the profile view is open', () => {
    renderHeader({ profileActive: true })

    expect(screen.getByRole('button', { name: 'Profile: Pedro Ramos' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('shows the uploaded avatar image when the user has one', () => {
    renderHeader({ user: { ...user, avatarUrl: '/api/users/7/avatar' } })

    const image = document.querySelector('img')
    expect(image).toHaveAttribute('src', '/api/users/7/avatar')
  })

  it('falls back to a placeholder when the display name and username are blank', () => {
    renderHeader({ user: { ...user, displayName: '   ', username: '   ' } })

    expect(screen.getByText('?')).toBeInTheDocument()
  })

  it('shows progress and disables logout while the request is in flight', () => {
    renderHeader({ loggingOut: true })

    const logout = screen.getByRole('button', { name: 'Log out' })
    expect(logout).toBeDisabled()
    expect(logout).toHaveTextContent('Logging out…')
    expect(screen.getByRole('status')).toHaveTextContent('Logging out…')
  })
})
