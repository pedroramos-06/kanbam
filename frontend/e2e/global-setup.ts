import type { FullConfig } from '@playwright/test'
import { apiUrlFrom } from './helpers'

/**
 * Playwright starts the Vite dev server before global setup. A public auth
 * bootstrap request proves the proxy and the e2e back end are answering.
 * Each test signs up its own user in fixtures.ts, so no shared board data is
 * cleared here.
 */
export default async function checkBackend(config: FullConfig): Promise<void> {
  const apiUrl = apiUrlFrom(config)
  const response = await fetch(`${apiUrl}/api/auth/csrf`)
  if (response.status !== 204) {
    throw new Error(
      `The back end at ${apiUrl} is not answering (${response.status}). ` +
        'Start it with the e2e profile before running the suite.',
    )
  }
}
