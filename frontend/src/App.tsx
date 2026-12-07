import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import BoardList from './components/BoardList'
import BoardView from './components/BoardView'
import ThemeToggle from './components/ThemeToggle'

const queryClient = new QueryClient()

export default function App() {
  const [selectedBoardId, setSelectedBoardId] = useState<number | null>(null)

  return (
    <QueryClientProvider client={queryClient}>
      <main className="min-h-screen bg-background px-6 py-8 text-foreground sm:px-8">
        <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Kanban</h1>
          <ThemeToggle />
        </header>
        <div className="mx-auto w-full max-w-7xl">
          {selectedBoardId === null ? (
            <BoardList onSelectBoard={setSelectedBoardId} />
          ) : (
            <BoardView boardId={selectedBoardId} onBack={() => setSelectedBoardId(null)} />
          )}
        </div>
      </main>
    </QueryClientProvider>
  )
}
