import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { useState } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { clearAuthenticatedState, meQueryKey } from './api/auth'
import { ApiError } from './api/client'
import type { User } from './api/types'
import AuthGate from './features/auth/AuthGate'

function createAppQueryClient(onUnauthorized: (username: string) => void): QueryClient {
  const holder: { client?: QueryClient } = {}
  const handleError = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401 && holder.client) {
      const currentUser = holder.client.getQueryData<User>(meQueryKey)
      clearAuthenticatedState(holder.client)
      if (currentUser) {
        onUnauthorized(currentUser.username)
      }
    }
  }
  const client = new QueryClient({
    queryCache: new QueryCache({ onError: handleError }),
    mutationCache: new MutationCache({ onError: handleError }),
  })
  holder.client = client
  return client
}

export default function App() {
  const [expiredUsername, setExpiredUsername] = useState<string | null>(null)
  const [queryClient] = useState(() =>
    createAppQueryClient((username) => setExpiredUsername(username)),
  )

  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate
        expiredUsername={expiredUsername}
        onAuthenticated={() => setExpiredUsername(null)}
      />
      <Toaster />
    </QueryClientProvider>
  )
}
