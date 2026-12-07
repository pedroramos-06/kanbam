export type SortMode = 'custom' | 'date' | 'priority'

export type Priority = 'low' | 'medium' | 'high' | 'urgent'

export interface BoardSummary {
  id: number
  name: string
  sortMode: SortMode
}

export interface Card {
  id: number
  title: string
  description: string | null
  dueDate: string | null // yyyy-MM-dd
  priority: Priority
  position: number
}

export interface BoardColumn {
  id: number
  name: string
  wipLimit: number
  cards: Card[]
}

export interface Board extends BoardSummary {
  columns: BoardColumn[]
}
