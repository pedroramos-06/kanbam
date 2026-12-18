import { cn } from '@/lib/utils'
import type { User } from '../api/types'

type AvatarUser = Pick<User, 'id' | 'username' | 'displayName' | 'avatarUrl'>

export type AvatarSize = 'sm' | 'md' | 'lg'

interface AvatarProps {
  user: AvatarUser
  size?: AvatarSize
  className?: string
}

const TONE_CLASSES = [
  'bg-avatar-1 text-avatar-1-foreground',
  'bg-avatar-2 text-avatar-2-foreground',
  'bg-avatar-3 text-avatar-3-foreground',
  'bg-avatar-4 text-avatar-4-foreground',
  'bg-avatar-5 text-avatar-5-foreground',
  'bg-avatar-6 text-avatar-6-foreground',
] as const

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'size-6 text-xs',
  md: 'size-8 text-sm',
  lg: 'size-16 text-lg',
}

export const AVATAR_TONE_COUNT = TONE_CLASSES.length

/** 1–2 uppercase initials from the first and last name parts, or the first two letters of one part. */
export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    return '?'
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase()
}

/** Stable palette index derived from the user id so an avatar keeps its tone. */
export function avatarToneIndex(userId: number): number {
  const id = Number.isFinite(userId) ? Math.trunc(userId) : 0
  const hash = Math.imul(id, 2654435761) >>> 0
  return hash % AVATAR_TONE_COUNT
}

export default function Avatar({ user, size = 'md', className }: AvatarProps) {
  const name = user.displayName.trim() || user.username.trim()
  const accessibleName = `${name || 'User'} avatar`

  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt={accessibleName}
        className={cn(
          'shrink-0 rounded-full border border-border object-cover',
          SIZE_CLASSES[size],
          className,
        )}
      />
    )
  }

  const tone = avatarToneIndex(user.id)
  return (
    <span
      role="img"
      aria-label={accessibleName}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-border font-medium select-none',
        SIZE_CLASSES[size],
        TONE_CLASSES[tone],
        className,
      )}
    >
      {initialsFor(name)}
    </span>
  )
}
