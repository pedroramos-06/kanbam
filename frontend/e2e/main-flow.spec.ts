import { expect, test } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'
import {
  apiUrlFrom,
  boardFromApi,
  card,
  columnCardTitles,
  createBoard,
  createCard,
  deleteBoard,
  lane,
  uniqueBoardName,
  type SeededBoard,
} from './helpers'

// One back end holds every spec's boards, so the specs run in sequence.
test.describe.configure({ mode: 'serial' })

let created: number[] = []

async function makeBoard(
  request: APIRequestContext,
  apiUrl: string,
  name: string,
): Promise<SeededBoard> {
  const board = await createBoard(request, apiUrl, uniqueBoardName(name))
  created.push(board.id)
  return board
}

/**
 * Each spec starts from the page's own empty list: the boards an earlier run or
 * a file-backed back end left behind are deleted, then the page is loaded fresh
 * (the list is client state). Seeding happens after that load only, so two page
 * loads never race for the same board.
 */
test.beforeEach(async ({ page, request }, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  const boards = (await (await request.get(`${apiUrl}/api/boards`)).json()) as { id: number }[]
  for (const board of boards) {
    await request.delete(`${apiUrl}/api/boards/${board.id}`)
  }
  await page.goto('/')
  await expect(page.getByText('No boards yet.')).toBeVisible()
})

// Every board a spec made goes, including a board for which the spec failed.
test.afterEach(async ({ request }, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  for (const boardId of created) {
    await deleteBoard(request, apiUrl, boardId)
  }
  created = []
})

/** A real pointer drag: press the card body, cross the 8px threshold, glide over the lane, release. */
async function dragCardTo(page: Page, title: string, into: string) {
  await card(page, title).hover()
  await page.mouse.down()
  const target = await lane(page, into).boundingBox()
  if (!target) throw new Error(`The lane "${into}" has no box`)
  // Into the lane's lower half: a drop on a card would insert around that card,
  // while the empty space below the last card means the end of the column.
  await page.mouse.move(target.x + target.width / 2, target.y + target.height - 24, { steps: 20 })
  await page.mouse.up()
}

/** Card titles inside one lane, top to bottom, as the DOM shows them. */
async function titlesIn(page: Page, columnName: string): Promise<string[]> {
  return lane(page, columnName)
    .getByRole('article')
    .evaluateAll((articles) =>
      articles.map((article) => (article as HTMLElement).innerText.split('\n')[0]),
    )
}

test('a card dragged to another column stays there after a reload', async ({
  page,
  request,
}, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  const board = await makeBoard(request, apiUrl, 'Main flow')
  const [toDo, inProgress] = board.columns
  for (const title of ['Ship the release', 'Write the changelog', 'Review the diff']) {
    await createCard(request, apiUrl, toDo.id, { title })
  }

  await page.reload()
  await page.getByRole('button', { name: board.name, exact: true }).click()
  await expect(lane(page, 'To Do').getByRole('article')).toHaveCount(3)

  // Act: drag the top card into In Progress with the mouse.
  await dragCardTo(page, 'Ship the release', inProgress.name)

  // Assert: the card moved, the server agrees, and a reload finds it there.
  await expect(
    lane(page, inProgress.name).getByRole('article', { name: 'Ship the release' }),
  ).toBeVisible()
  await expect(lane(page, 'To Do').getByRole('article', { name: 'Ship the release' })).toHaveCount(0)
  expect(await columnCardTitles(request, apiUrl, board.id, inProgress.name)).toEqual([
    'Ship the release',
  ])

  // No router: a reload lands on the list, and the board is reopened from there.
  await page.reload()
  await page.getByRole('button', { name: board.name, exact: true }).click()
  await expect(
    lane(page, inProgress.name).getByRole('article', { name: 'Ship the release' }),
  ).toBeVisible()
  await expect(lane(page, 'To Do').getByRole('article')).toHaveCount(2)
})

test('from an empty list: create a board, add a card, drag it', async ({
  page,
  request,
}, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  const boardName = uniqueBoardName('From scratch')

  // The board is created in the browser, so nothing is seeded for it.
  await page.getByLabel('Board name').fill(boardName)
  await page.getByRole('button', { name: 'Create board' }).click()
  await page.getByRole('button', { name: boardName, exact: true }).click()
  for (const name of ['To Do', 'In Progress', 'Done']) {
    await expect(lane(page, name)).toBeVisible()
  }

  await lane(page, 'To Do').getByRole('button', { name: 'New card' }).click()
  await page.getByLabel('Title').fill('Drafted in the browser')
  await page.getByRole('button', { name: 'Create card' }).click()
  await expect(
    lane(page, 'To Do').getByRole('article', { name: 'Drafted in the browser' }),
  ).toBeVisible()

  await dragCardTo(page, 'Drafted in the browser', 'Done')
  await expect(lane(page, 'Done').getByRole('article', { name: 'Drafted in the browser' })).toBeVisible()
  await expect.poll(() => titlesIn(page, 'Done')).toEqual(['Drafted in the browser'])

  // Only the browser knows the new board's id; find it by its unique name.
  const boards = (await (await request.get(`${apiUrl}/api/boards`)).json()) as {
    id: number
    name: string
  }[]
  created.push(...boards.filter((board) => board.name === boardName).map((board) => board.id))
})

test('dropping into a full column shows the limit and the card returns to its start', async ({
  page,
  request,
}, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  // In Progress is full at its default limit of 3; the card to drag sits in Done.
  const board = await makeBoard(request, apiUrl, 'Rejection')
  const [, inProgress, done] = board.columns
  for (const title of ['One', 'Two', 'Three']) {
    await createCard(request, apiUrl, inProgress.id, { title })
  }
  await createCard(request, apiUrl, done.id, { title: 'Restless' })
  expect((await boardFromApi(request, apiUrl, board.id)).columns[1].cards).toHaveLength(3)

  await page.reload()
  await page.getByRole('button', { name: board.name, exact: true }).click()
  await expect(lane(page, inProgress.name).getByText('Full', { exact: true })).toBeVisible()

  await dragCardTo(page, 'Restless', inProgress.name)

  // The server's message names the column and its limit (UI-3)...
  await expect(page.getByText("Column 'In Progress' is full (3/3).", { exact: true })).toBeVisible()
  // ...the card is back where it started...
  await expect(lane(page, done.name).getByRole('article', { name: 'Restless' })).toBeVisible()
  await expect(lane(page, inProgress.name).getByRole('article', { name: 'Restless' })).toHaveCount(0)
  // ...and the board re-synced to a server that never took the card.
  expect(await columnCardTitles(request, apiUrl, board.id, inProgress.name)).toEqual([
    'One',
    'Two',
    'Three',
  ])
  expect(await columnCardTitles(request, apiUrl, board.id, done.name)).toEqual(['Restless'])
  await expect(lane(page, inProgress.name).getByRole('article')).toHaveCount(3)
})
