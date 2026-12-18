export type SortMode = 'custom' | 'date' | 'priority'

export type Priority = 'low' | 'medium' | 'high' | 'urgent'

export type Role = 'owner' | 'member'

export interface User {
  id: number
  username: string
  displayName: string
  avatarUrl: string | null
}

export interface Member {
  userId: number
  username: string
  displayName: string
  avatarUrl: string | null
  role: Role
}

export interface BoardSummary {
  id: number
  name: string
  sortMode: SortMode
  role: Role
  owner: User
}

export interface Card {
  id: number
  title: string
  description: string | null
  dueDate: string | null // yyyy-MM-dd
  priority: Priority
  position: number
  assignee: User | null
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
