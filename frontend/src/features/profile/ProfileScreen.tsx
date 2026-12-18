import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import type { User } from '../../api/types'

interface ProfileScreenProps {
  user: User
  onBack: () => void
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    return '?'
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase()
}

export default function ProfileScreen({ user, onBack }: ProfileScreenProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <section aria-labelledby="profile-heading" className="mt-12">
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          Back to boards
        </Button>
        <h2
          ref={headingRef}
          id="profile-heading"
          tabIndex={-1}
          className="rounded-sm text-2xl font-semibold tracking-tight text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
        >
          Profile
        </h2>
      </div>

      <div className="mt-4 max-w-md rounded-xl border border-border bg-card p-6 shadow-card">
        <div className="flex items-center gap-4">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt=""
              className="size-16 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex size-16 shrink-0 items-center justify-center rounded-full bg-muted text-lg font-medium text-muted-foreground"
            >
              {initialsFor(user.displayName || user.username)}
            </span>
          )}
          <div className="min-w-0">
            <p className="break-words text-base font-medium text-foreground">
              {user.displayName}
            </p>
            <p className="truncate text-sm text-muted-foreground">@{user.username}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
