import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import BoardList from '@/components/BoardList'
import BoardView from '@/components/BoardView'
import Header from '@/components/Header'
import ProfileScreen from '@/features/profile/ProfileScreen'
import { cn } from '@/lib/utils'
import { clearAuthenticatedState, logout as logoutRequest } from '../../api/auth'
import { apiErrorMessage } from '../../api/client'
import type { User } from '../../api/types'

export default function AuthenticatedApp({ user }: { user: User }) {
  const queryClient = useQueryClient()
  const logout = useMutation({
    mutationFn: () => logoutRequest(),
    onSuccess: () => {
      clearAuthenticatedState(queryClient)
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, 'Could not log out.'))
    },
  })
  const [selectedBoardId, setSelectedBoardId] = useState<number | null>(null)
  const [view, setView] = useState<'boards' | 'profile'>('boards')

  useEffect(() => {
    document.getElementById('boards-heading')?.focus()
  }, [])

  function handleLogout() {
    logout.mutate()
  }

  function handleProfileBack() {
    setView('boards')
    requestAnimationFrame(() => document.getElementById('profile-control')?.focus())
  }

  return (
    <main
      className={cn(
        'flex min-h-screen flex-col bg-background px-6 py-8 text-foreground sm:px-8',
        // The board owns the viewport from 1024px up, so its lanes scroll
        // internally instead of growing the page. Below that the page scrolls.
        view === 'boards' && selectedBoardId !== null && 'lg:h-dvh lg:overflow-hidden',
      )}
    >
      <Header
        user={user}
        onOpenProfile={() => setView('profile')}
        onLogout={handleLogout}
        loggingOut={logout.isPending}
        profileActive={view === 'profile'}
      />
      <div className="mx-auto flex w-full max-w-7xl flex-col lg:min-h-0 lg:flex-1">
        {view === 'profile' ? (
          <ProfileScreen user={user} onBack={handleProfileBack} />
        ) : selectedBoardId === null ? (
          <BoardList onSelectBoard={setSelectedBoardId} />
        ) : (
          <BoardView boardId={selectedBoardId} onBack={() => setSelectedBoardId(null)} />
        )}
      </div>
    </main>
  )
}
