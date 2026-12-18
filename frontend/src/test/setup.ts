import '@testing-library/jest-dom/vitest'
import { beforeEach, vi } from 'vitest'

// jsdom has no server to set the CSRF cookie. Tests start as a browser that
// has already bootstrapped `/api/auth/csrf`; client tests clear it explicitly
// when they exercise the bootstrap path.
beforeEach(() => {
  document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
})

if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}
