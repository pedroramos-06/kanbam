import { expect, test } from '@playwright/test'

test('opens the theme menu with an entrance animation', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: 'Theme' }).click()
  const content = page.locator('[data-slot="dropdown-menu-content"]')
  await expect(content).toBeVisible()

  const animation = await content.evaluate((element) => {
    const styles = getComputedStyle(element)
    return { name: styles.animationName, duration: styles.animationDuration }
  })

  expect(animation.name).not.toBe('none')
})
