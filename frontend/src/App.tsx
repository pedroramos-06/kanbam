import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import BoardList from './components/BoardList'

const queryClient = new QueryClient()

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <main className="min-h-screen bg-slate-50 p-8">
        <h1 className="text-2xl font-semibold text-slate-900">Kanban</h1>
        <BoardList />
      </main>
    </QueryClientProvider>
  )
}
