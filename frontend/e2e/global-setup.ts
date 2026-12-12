import type { FullConfig } from '@playwright/test'
import { apiUrlFrom } from './helpers'

/**
 * Every back-end start under the `e2e` profile begins with an empty in-memory
 * database. Clearing the boards first means a back end left running on a file
 * database starts the suite from the same empty state instead of failing on
 * boards an earlier run created.
 */
export default async function clearBoards(config: FullConfig): Promise<void> {
  const apiUrl = apiUrlFrom(config)
  const response = await fetch(`${apiUrl}/api/boards`)
  if (!response.ok) {
    throw new Error(
      `The back end at ${apiUrl} is not answering (${response.status}). ` +
        'Start it with the e2e profile before running the suite.',
    )
  }
  const boards = (await response.json()) as { id: number }[]
  for (const board of boards) {
    await fetch(`${apiUrl}/api/boards/${board.id}`, { method: 'DELETE' })
  }
}
