export type SortMode = 'custom' | 'date' | 'priority'

export interface BoardSummary {
  id: number
  name: string
  sortMode: SortMode
}
