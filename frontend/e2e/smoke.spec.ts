import { expect, test } from '@playwright/test'

test('loads the app with the local Geist face and no third-party requests', async ({ page }) => {
  const thirdPartyRequests: string[] = []

  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
      thirdPartyRequests.push(request.url())
    }
  })

  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Kanban' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Theme' })).toBeVisible()

  await page.evaluate(async () => {
    await document.fonts.load('16px "Geist Variable"')
    await document.fonts.ready
  })

  const fontIsAvailable = await page.evaluate(() =>
    document.fonts.check('16px "Geist Variable"'),
  )
  const themeIsApplied = await page.evaluate(
    () => document.documentElement.style.colorScheme === 'light' || document.documentElement.style.colorScheme === 'dark',
  )

  expect(fontIsAvailable).toBe(true)
  expect(themeIsApplied).toBe(true)
  expect(thirdPartyRequests).toEqual([])
})
