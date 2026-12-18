import { useQueryClient } from '@tanstack/react-query'
import { RotateCw } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import Header from '../../components/Header'
import { useMe } from '../../api/auth'
import { ApiError } from '../../api/client'
import AuthenticatedApp from './AuthenticatedApp'
import AuthScreen from './AuthScreen'

interface AuthGateProps {
  expiredUsername: string | null
  onAuthenticated: () => void
}

export default function AuthGate({ expiredUsername, onAuthenticated }: AuthGateProps) {
  const queryClient = useQueryClient()
  const me = useMe()
  const user = me.data ?? null

  useEffect(() => {
    if (!user) {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' })
    }
  }, [user, queryClient])

  if (user) {
    return <AuthenticatedApp user={user} />
  }

  const isUnauthenticated = me.error instanceof ApiError && me.error.status === 401
  const errorDetail = me.error instanceof ApiError ? me.error.message : null

  return (
    <main className="flex min-h-screen flex-col bg-background px-6 py-8 text-foreground sm:px-8">
      <Header user={null} />
      {me.isPending ? (
        <p
          role="status"
          className="mx-auto mt-12 w-full max-w-sm text-sm text-muted-foreground"
        >
          Checking your session…
        </p>
      ) : me.isError && !isUnauthenticated ? (
        <section
          role="alert"
          className="mx-auto mt-12 w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-card"
        >
          <p className="text-sm text-destructive">Could not check your session.</p>
          {errorDetail ? (
            <p className="mt-1 text-xs text-muted-foreground">{errorDetail}</p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            disabled={me.isFetching}
            onClick={() => void me.refetch()}
          >
            <RotateCw aria-hidden="true" />
            Retry
          </Button>
        </section>
      ) : (
        <AuthScreen
          sessionNotice={
            expiredUsername !== null ? 'Your session ended. Log in to continue.' : null
          }
          initialUsername={expiredUsername ?? ''}
          onAuthenticated={onAuthenticated}
        />
      )}
    </main>
  )
}
