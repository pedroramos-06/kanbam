import { expect, test } from '@playwright/test'
import {
  apiUrlFrom,
  boardTracker,
  columnCardTitles,
  createCard,
  dragCardTo,
  lane,
} from './helpers'

// Every board this spec made goes, including one made by a spec that failed.
const boards = boardTracker()

test.afterEach(async ({ request }, testInfo) => {
  await boards.cleanup(request, apiUrlFrom(testInfo.config))
})

/**
 * WIP-6: the rule holds for a second browser tab whose view is stale. The two
 * tabs share one browser context, as two tabs of one browser do. Tab B loads
 * the board while the last slot is free, tab A fills it, and tab B then drops
 * into the slot it still believes is open.
 */
test('a stale tab that drops into a slot another tab filled is refused and re-synced', async ({
  page,
  context,
  request,
}, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  const board = await boards.make(request, apiUrl, 'Two tabs')
  const [, inProgress, done] = board.columns
  await createCard(request, apiUrl, inProgress.id, { title: 'One' })
  await createCard(request, apiUrl, inProgress.id, { title: 'Two' })
  await createCard(request, apiUrl, done.id, { title: 'Late arrival' })

  // Tab A is the tab the user is working in.
  await page.goto('/')
  await page.getByRole('button', { name: board.name, exact: true }).click()
  await expect(lane(page, inProgress.name).getByRole('article')).toHaveCount(2)

  // Tab B opens the same board while In Progress still has its last slot free.
  const staleTab = await context.newPage()
  await staleTab.goto('/')
  await staleTab.getByRole('button', { name: board.name, exact: true }).click()
  await expect(lane(staleTab, inProgress.name).getByRole('article')).toHaveCount(2)
  await expect(
    lane(staleTab, inProgress.name).getByText('Full', { exact: true }),
  ).toHaveCount(0)

  // Tab A fills the slot through the interface.
  await lane(page, inProgress.name).getByRole('button', { name: 'New card' }).click()
  await page.getByLabel('Title').fill('Three')
  await page.getByRole('button', { name: 'Create card' }).click()
  await expect(lane(page, inProgress.name).getByRole('article')).toHaveCount(3)
  await expect(lane(page, inProgress.name).getByText('Full', { exact: true })).toBeVisible()

  // Tab B never learned about it: it still shows the free slot.
  await expect(lane(staleTab, inProgress.name).getByRole('article')).toHaveCount(2)

  // Act: tab B drops into the slot the server no longer has.
  await dragCardTo(staleTab, 'Late arrival', inProgress.name)

  // UI-3: the server's message names the column and its limit...
  await expect(
    staleTab.getByText("Column 'In Progress' is full (3/3).", { exact: true }),
  ).toBeVisible()
  // ...the card is back where it started...
  await expect(
    lane(staleTab, done.name).getByRole('article', { name: 'Late arrival' }),
  ).toBeVisible()
  await expect(
    lane(staleTab, inProgress.name).getByRole('article', { name: 'Late arrival' }),
  ).toHaveCount(0)
  // ...and tab B re-synced to the server: the column is full and holds the card
  // tab A created, which tab B had never seen (WIP-6).
  await expect(lane(staleTab, inProgress.name).getByRole('article')).toHaveCount(3)
  await expect(
    lane(staleTab, inProgress.name).getByRole('article', { name: 'Three' }),
  ).toBeVisible()
  await expect(lane(staleTab, inProgress.name).getByText('Full', { exact: true })).toBeVisible()

  // The server never took the card.
  expect(await columnCardTitles(request, apiUrl, board.id, inProgress.name)).toEqual([
    'One',
    'Two',
    'Three',
  ])
  expect(await columnCardTitles(request, apiUrl, board.id, done.name)).toEqual([
    'Late arrival',
  ])
})
