import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { User } from '../api/types'
import ThemeToggle from './ThemeToggle'

interface HeaderProps {
  user: User | null
  onOpenProfile?: () => void
  onLogout?: () => void
  loggingOut?: boolean
  profileActive?: boolean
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

export default function Header({
  user,
  onOpenProfile,
  onLogout,
  loggingOut = false,
  profileActive = false,
}: HeaderProps) {
  return (
    <header className="mx-auto flex w-full max-w-7xl shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="shrink-0 text-2xl font-semibold tracking-tight">Kanban</h1>
      <div className="ml-auto flex min-w-0 items-center gap-1">
        {user ? (
          <>
            <button
              type="button"
              id="profile-control"
              aria-label={`Profile: ${user.displayName}`}
              aria-current={profileActive ? 'page' : undefined}
              onClick={onOpenProfile}
              className={cn(
                'inline-flex h-8 min-w-0 items-center gap-2 rounded-md border border-border px-2 text-sm font-medium text-foreground transition-colors duration-fast ease-standard hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none active:bg-muted',
                profileActive ? 'bg-muted' : 'bg-card',
              )}
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt=""
                  className="size-6 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
                >
                  {initialsFor(user.displayName || user.username)}
                </span>
              )}
              <span className="max-w-20 truncate sm:max-w-48">{user.displayName}</span>
            </button>
            <Button
              type="button"
              variant="ghost"
              onClick={onLogout}
              disabled={loggingOut}
              aria-label="Log out"
              aria-busy={loggingOut}
            >
              <LogOut aria-hidden="true" />
              {loggingOut ? 'Logging out…' : 'Log out'}
            </Button>
            {loggingOut ? (
              <span role="status" className="sr-only">
                Logging out…
              </span>
            ) : null}
          </>
        ) : null}
        <ThemeToggle />
      </div>
    </header>
  )
}
