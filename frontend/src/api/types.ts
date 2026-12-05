export type SortMode = 'custom' | 'date' | 'priority'

export interface BoardSummary {
  id: number
  name: string
  sortMode: SortMode
}

export interface Column {
  id: number
  name: string
  wipLimit: number
  cards: unknown[] // replaced with Card[] when the cards feature lands (Task 8)
}

export interface Board extends BoardSummary {
  columns: Column[]
}
