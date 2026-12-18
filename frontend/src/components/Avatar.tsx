import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { avatarImageSrc, avatarToneIndex, initialsFor, markAvatarSeen } from '../lib/avatar'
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
  lg: 'size-16 text-2xl',
}

export default function Avatar({ user, size = 'md', className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const name = user.displayName.trim() || user.username.trim()
  const accessibleName = `${name || 'User'} avatar`
  const imageSrc = user.avatarUrl ? avatarImageSrc(user.avatarUrl) : null

  useEffect(() => {
    if (user.avatarUrl && imageSrc) {
      markAvatarSeen(user.avatarUrl)
    }
  }, [user.avatarUrl, imageSrc])

  if (imageSrc && failedSrc !== imageSrc) {
    return (
      <img
        src={imageSrc}
        alt={accessibleName}
        onError={() => setFailedSrc(imageSrc)}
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
