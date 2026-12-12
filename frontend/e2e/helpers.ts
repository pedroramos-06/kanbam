import type { APIRequestContext, Page } from '@playwright/test'

/**
 * The back end the suite drives: 127.0.0.1:8080, reached through the Vite
 * proxy, on the e2e profile's fresh in-memory database, as the documented
 * `npm run test:e2e` does. A run that must not stop a dev back end points the
 * suite elsewhere by declaring `apiUrl` in its Playwright `metadata`.
 */
export const apiUrlFrom = (config: { metadata: Record<string, string> }): string =>
  config.metadata.apiUrl ?? 'http://127.0.0.1:8080'

export interface SeededCard {
  id: number
  title: string
  position: number
}

export interface SeededColumn {
  id: number
  name: string
  wipLimit: number
  cards: SeededCard[]
}

export interface SeededBoard {
  id: number
  name: string
  columns: SeededColumn[]
}

export interface CardSeed {
  title: string
  description?: string | null
  dueDate?: string | null
  priority?: 'low' | 'medium' | 'high' | 'urgent'
}

/** A stray board with a name that no other spec or run will ever use. */
export function uniqueBoardName(label: string): string {
  return `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

async function expectOk(
  response: { ok(): boolean; status(): number; text(): Promise<string> },
  what: string,
): Promise<void> {
  if (!response.ok()) {
    throw new Error(`${what} failed: ${response.status()} ${await response.text()}`)
  }
}

/**
 * Seeding goes through the API rather than the UI: each spec creates its own
 * board here, so no two specs share a board and nothing an earlier test made
 * can answer a selector. The checks themselves then drive the real interface.
 */
export async function createBoard(
  request: APIRequestContext,
  apiUrl: string,
  name: string,
): Promise<SeededBoard> {
  const response = await request.post(`${apiUrl}/api/boards`, { data: { name } })
  await expectOk(response, 'Creating the board')
  return (await response.json()) as SeededBoard
}

export async function createCard(
  request: APIRequestContext,
  apiUrl: string,
  columnId: number,
  seed: CardSeed,
): Promise<SeededCard> {
  const response = await request.post(`${apiUrl}/api/columns/${columnId}/cards`, {
    data: {
      title: seed.title,
      description: seed.description ?? null,
      dueDate: seed.dueDate ?? null,
      priority: seed.priority ?? 'medium',
    },
  })
  await expectOk(response, `Creating the card "${seed.title}"`)
  return (await response.json()) as SeededCard
}

export async function deleteBoard(
  request: APIRequestContext,
  apiUrl: string,
  boardId: number,
): Promise<void> {
  await request.delete(`${apiUrl}/api/boards/${boardId}`)
}

/** Titles of one column's cards in custom order, read straight from the server. */
export async function columnCardTitles(
  request: APIRequestContext,
  apiUrl: string,
  boardId: number,
  columnName: string,
): Promise<string[]> {
  const board = await boardFromApi(request, apiUrl, boardId)
  const column = board.columns.find((candidate) => candidate.name === columnName)
  return column?.cards.map((card) => card.title) ?? []
}

/** The board as the server returns it. */
export async function boardFromApi(
  request: APIRequestContext,
  apiUrl: string,
  boardId: number,
): Promise<SeededBoard> {
  const response = await request.get(`${apiUrl}/api/boards/${boardId}`)
  await expectOk(response, 'Reading the board')
  return (await response.json()) as SeededBoard
}

/**
 * A lane is a `section` with no role of its own and a heading without a line
 * break, so neither is a landmark and the board region prints it as nothing.
 * The lane's stable address is its heading: the section is the nearest ancestor
 * of the `h3` that names it.
 */
export function lane(page: Page, name: string) {
  return page
    .getByRole('heading', { name, level: 3 })
    .locator('xpath=ancestor::section[1]')
}

/** A card is an article named by its title. */
export function card(page: Page, title: string) {
  return page.getByRole('article', { name: title })
}
