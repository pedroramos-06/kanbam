import { expect, test } from '@playwright/test'
import {
  apiUrlFrom,
  boardTracker,
  columnCardTitles,
  createCard,
  lane,
} from './helpers'

const boards = boardTracker()

test.afterEach(async ({ request }, testInfo) => {
  await boards.cleanup(request, apiUrlFrom(testInfo.config))
})

/**
 * UI-7: a card is moved to another column with the keyboard only. The grip is
 * the keyboard activator; Space lifts the card, the arrow keys walk it to the
 * next lane and Space drops it. No pointer event is used anywhere in the test.
 */
test('a card moves to another column with the keyboard only', async ({
  page,
  request,
}, testInfo) => {
  const apiUrl = apiUrlFrom(testInfo.config)
  const board = await boards.make(request, apiUrl, 'Keyboard')
  const [toDo, inProgress] = board.columns
  await createCard(request, apiUrl, toDo.id, { title: 'Keyboard journey' })

  await page.goto('/')
  await page.getByRole('button', { name: board.name, exact: true }).click()
  await expect(
    lane(page, toDo.name).getByRole('article', { name: 'Keyboard journey' }),
  ).toBeVisible()

  // Only the keyboard: focus the grip, lift with Space, walk right, drop.
  await lane(page, toDo.name)
    .getByRole('button', { name: 'Drag Keyboard journey' })
    .focus()
  await page.keyboard.press('Space')
  // The lift announces the card, then the first hover target in the same lane.
  await expect(page.locator('[data-drag-announcement="polite"]')).toContainText(
    'Keyboard journey',
  )

  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-drag-announcement="polite"]')).toContainText(
    'In Progress',
  )

  await page.keyboard.press('Space')
  await expect(page.locator('[data-drag-announcement="outcome"]')).toHaveText(
    'Moved to In Progress, position 1 of 1.',
  )

  await expect(
    lane(page, inProgress.name).getByRole('article', { name: 'Keyboard journey' }),
  ).toBeVisible()
  await expect(
    lane(page, toDo.name).getByRole('article', { name: 'Keyboard journey' }),
  ).toHaveCount(0)
  expect(await columnCardTitles(request, apiUrl, board.id, inProgress.name)).toEqual([
    'Keyboard journey',
  ])
})
