import { test as base, expect } from '@playwright/test'

const PASSWORD = 'correct horse battery'
let userSequence = 0

/**
 * Every test gets a fresh authenticated user and a session cookie in its
 * browser context. Seeding calls through the `request` fixture reuse the
 * context's cookies and CSRF header, so specs drive the real security filter
 * chain without test-only bypasses.
 */
export const test = base.extend<{ authenticated: string }>({
  authenticated: [
    async ({ context, baseURL }, provide) => {
      if (!baseURL) {
        throw new Error('Playwright baseURL is required to authenticate E2E users')
      }

      const csrfResponse = await context.request.get(`${baseURL}/api/auth/csrf`)
      if (!csrfResponse.ok()) {
        throw new Error(`GET /api/auth/csrf failed: ${csrfResponse.status()}`)
      }
      const csrfToken = (await context.cookies()).find(
        (cookie) => cookie.name === 'XSRF-TOKEN',
      )?.value
      if (!csrfToken) {
        throw new Error('GET /api/auth/csrf did not set the XSRF-TOKEN cookie')
      }

      const username = `e2e_${Date.now().toString(36)}_${userSequence++}`
      const signupResponse = await context.request.post(`${baseURL}/api/auth/signup`, {
        headers: { 'X-XSRF-TOKEN': csrfToken },
        data: {
          username,
          displayName: 'E2E User',
          password: PASSWORD,
        },
      })
      if (!signupResponse.ok()) {
        throw new Error(
          `POST /api/auth/signup failed: ${signupResponse.status()} ${await signupResponse.text()}`,
        )
      }

      const effectiveToken =
        (await context.cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')?.value ??
        csrfToken
      await provide(effectiveToken)
    },
    { auto: true },
  ],
  request: async ({ playwright, baseURL, context, authenticated }, provide) => {
    const api = await playwright.request.newContext({
      baseURL,
      storageState: await context.storageState(),
      extraHTTPHeaders: { 'X-XSRF-TOKEN': authenticated },
    })
    await provide(api)
    await api.dispose()
  },
})

export { expect }
