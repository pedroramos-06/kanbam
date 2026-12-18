import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { User } from '../api/types'
import Avatar, { AVATAR_TONE_COUNT, avatarToneIndex, initialsFor } from './Avatar'

const user: User = {
  id: 7,
  username: 'pedro',
  displayName: 'Pedro Ramos',
  avatarUrl: null,
}

describe('Avatar', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders the uploaded image with an accessible name when avatarUrl is present', () => {
    render(<Avatar user={{ ...user, avatarUrl: '/api/users/7/avatar' }} />)

    const image = screen.getByRole('img', { name: 'Pedro Ramos avatar' })
    expect(image).toHaveAttribute('src', '/api/users/7/avatar')
    expect(image).toHaveClass('size-8')
    expect(screen.queryByText('PR')).not.toBeInTheDocument()
  })

  it('renders two initials from the first and last name on a deterministic palette tone', () => {
    render(<Avatar user={user} />)

    const fallback = screen.getByRole('img', { name: 'Pedro Ramos avatar' })
    expect(fallback).toHaveTextContent('PR')
    expect(fallback).toHaveClass(`bg-avatar-${avatarToneIndex(user.id) + 1}`)
    expect(fallback).toHaveClass(`text-avatar-${avatarToneIndex(user.id) + 1}-foreground`)
    expect(fallback).toHaveClass('size-8')
  })

  it('uses the first two letters for a single-part name and uppercases them', () => {
    render(<Avatar user={{ ...user, displayName: 'ada' }} />)

    expect(screen.getByRole('img', { name: 'ada avatar' })).toHaveTextContent('AD')
  })

  it('falls back to the username when the display name is blank', () => {
    render(<Avatar user={{ ...user, displayName: '   ', username: 'pedro_lovelace' }} />)

    expect(screen.getByRole('img', { name: 'pedro_lovelace avatar' })).toHaveTextContent('PE')
  })

  it('uses a placeholder when both display name and username are blank', () => {
    render(<Avatar user={{ ...user, displayName: '   ', username: '   ' }} />)

    expect(screen.getByRole('img', { name: 'User avatar' })).toHaveTextContent('?')
  })

  it('supports the header and profile sizes', () => {
    const { rerender } = render(<Avatar user={user} size="sm" />)
    expect(screen.getByRole('img', { name: 'Pedro Ramos avatar' })).toHaveClass('size-6')

    rerender(<Avatar user={user} size="lg" />)
    expect(screen.getByRole('img', { name: 'Pedro Ramos avatar' })).toHaveClass('size-16')
  })

  it('derives a stable tone from the user id across all palette entries', () => {
    expect(AVATAR_TONE_COUNT).toBe(6)
    for (let id = 1; id <= 60; id += 1) {
      const tone = avatarToneIndex(id)
      expect(tone).toBeGreaterThanOrEqual(0)
      expect(tone).toBeLessThan(AVATAR_TONE_COUNT)
      expect(avatarToneIndex(id)).toBe(tone)
    }
    const tones = new Set(Array.from({ length: 60 }, (_, index) => avatarToneIndex(index + 1)))
    expect(tones.size).toBe(AVATAR_TONE_COUNT)
    expect(avatarToneIndex(user.id)).toBe(avatarToneIndex(user.id))
  })

  it('keeps the tone stable when the display name changes', () => {
    const { rerender } = render(<Avatar user={user} />)
    const before = screen.getByRole('img').className

    rerender(<Avatar user={{ ...user, displayName: 'Pedro Updated' }} />)
    const updated = screen.getByRole('img')
    const after = updated.className

    expect(after).toContain(`bg-avatar-${avatarToneIndex(user.id) + 1}`)
    expect(updated).toHaveTextContent('PU')
    expect(before).toContain(`bg-avatar-${avatarToneIndex(user.id) + 1}`)
  })

  it('uses semantic avatar tokens for every palette tone, never raw colours', () => {
    const seen = new Set<number>()
    for (let id = 1; id <= 60; id += 1) {
      const tone = avatarToneIndex(id)
      const { unmount } = render(
        <Avatar user={{ ...user, id, displayName: `User ${id}` }} />,
      )
      const fallback = screen.getByRole('img', { name: `User ${id} avatar` })
      expect(fallback).toHaveClass(`bg-avatar-${tone + 1}`)
      expect(fallback).toHaveClass(`text-avatar-${tone + 1}-foreground`)
      expect(fallback.className).not.toMatch(/#[0-9a-f]{3,8}|rgb\(|bg-\[/)
      seen.add(tone)
      unmount()
    }
    expect(seen.size).toBe(AVATAR_TONE_COUNT)
  })

  it('normalizes initials for blank input', () => {
    expect(initialsFor('')).toBe('?')
    expect(initialsFor('  ')).toBe('?')
    expect(initialsFor('  grace   brewster   hopper ')).toBe('GH')
  })
})
