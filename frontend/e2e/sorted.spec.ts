import { expect, test } from '@playwright/test'
import {
  apiUrlFrom,
  boardFromApi,
  boardTracker,
  createCard,
  dragCardTo,
  lane,
  titlesIn,
} from './helpers'

const boards = boardTracker()

test.afterEach(async ({ request }, testInfo) => {
  await boards.cleanup(request, apiUrlFrom(testInfo.config))
})

/**
 * UI-6 in a sorted view. The server's priority order is on screen, so a
 * within-column drop promises an order the server refuses: the interface sends
 * nothing. A cross-column drop is still sent, and the server appends it, so the
 * card sits at the bottom of the target's custom order.
 */
test('in priority mode a within-column drag is a no-op and a cross-column drag lands at the bottom', async ({
  page,
  request,
}, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  const board = await boards.make(request, apiUrl, 'Sorted view')
  const [toDo, inProgress] = board.columns
  await createCard(request, apiUrl, toDo.id, { title: 'Urgent fix', priority: 'urgent' })
  await createCard(request, apiUrl, toDo.id, { title: 'Later polish', priority: 'low' })
  await createCard(request, apiUrl, toDo.id, { title: 'Medium work', priority: 'medium' })
  await createCard(request, apiUrl, inProgress.id, { title: 'Busy one', priority: 'urgent' })
  await createCard(request, apiUrl, inProgress.id, { title: 'Busy two', priority: 'high' })

  // Every move request the interface sends, to prove the blocked one sends none.
  const moves: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/api\/cards\/\d+\/move$/.test(request.url())) {
      moves.push(request.url())
    }
  })

  await page.goto('/')
  await page.getByRole('button', { name: board.name, exact: true }).click()
  await expect(lane(page, toDo.name).getByRole('article')).toHaveCount(3)

  // The priority order differs from the stored custom order.
  await page.getByRole('radio', { name: 'Priority' }).click()
  await expect
    .poll(() => titlesIn(page, toDo.name))
    .toEqual(['Urgent fix', 'Medium work', 'Later polish'])

  const before = await boardFromApi(request, apiUrl, board.id)

  // Act: drag the top card to the bottom of its own lane.
  await dragCardTo(page, 'Urgent fix', toDo.name)

  // The interface says why, and sends nothing.
  await expect(
    page.getByText(
      'Reordering is unavailable while sorted by priority. Switch to Custom to reorder.',
      { exact: true },
    ),
  ).toBeVisible()
  expect(moves).toEqual([])
  // Nothing moved, in the DOM or on the server.
  expect(await titlesIn(page, toDo.name)).toEqual([
    'Urgent fix',
    'Medium work',
    'Later polish',
  ])
  expect(await boardFromApi(request, apiUrl, board.id)).toEqual(before)

  // Act: a cross-column drop is still allowed; the card is low priority, so it
  // is last in the priority view as well as at the bottom of the custom order.
  await dragCardTo(page, 'Later polish', inProgress.name)

  await expect(
    page.locator('[data-drag-announcement="outcome"]'),
  ).toHaveText('Moved to In Progress, position 3 of 3.')
  await expect(lane(page, inProgress.name).getByRole('article')).toHaveCount(3)
  expect(await titlesIn(page, inProgress.name)).toEqual([
    'Busy one',
    'Busy two',
    'Later polish',
  ])

  // The server appended it: custom position 2 in the target, positions 0-1 left
  // in the source (SORT-5, SORT-6).
  const after = await boardFromApi(request, apiUrl, board.id)
  const target = after.columns.find((column) => column.id === inProgress.id)
  expect(target?.cards.map((card) => [card.title, card.position])).toEqual([
    ['Busy one', 0],
    ['Busy two', 1],
    ['Later polish', 2],
  ])
  const source = after.columns.find((column) => column.id === toDo.id)
  expect(source?.cards.map((card) => [card.title, card.position])).toEqual([
    ['Urgent fix', 0],
    ['Medium work', 1],
  ])
})
