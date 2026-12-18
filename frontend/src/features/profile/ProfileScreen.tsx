import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef } from 'react'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import type { User } from '../../api/types'

interface ProfileScreenProps {
  user: User
  onBack: () => void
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
          <Avatar user={user} size="lg" />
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
