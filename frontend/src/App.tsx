import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'
import BoardList from './components/BoardList'
import BoardView from './components/BoardView'
import ThemeToggle from './components/ThemeToggle'

const queryClient = new QueryClient()

export default function App() {
  const [selectedBoardId, setSelectedBoardId] = useState<number | null>(null)

  return (
    <QueryClientProvider client={queryClient}>
      <main
        className={cn(
          'flex min-h-screen flex-col bg-background px-6 py-8 text-foreground sm:px-8',
          // The board owns the viewport from 1024px up, so its lanes scroll
          // internally instead of growing the page. Below that the page scrolls.
          selectedBoardId !== null && 'lg:h-dvh lg:overflow-hidden',
        )}
      >
        <header className="mx-auto flex w-full max-w-7xl shrink-0 items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Kanban</h1>
          <ThemeToggle />
        </header>
        <div className="mx-auto flex w-full max-w-7xl flex-col lg:min-h-0 lg:flex-1">
          {selectedBoardId === null ? (
            <BoardList onSelectBoard={setSelectedBoardId} />
          ) : (
            <BoardView boardId={selectedBoardId} onBack={() => setSelectedBoardId(null)} />
          )}
        </div>
      </main>
      <Toaster />
    </QueryClientProvider>
  )
}
