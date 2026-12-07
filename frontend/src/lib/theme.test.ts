import { describe, expect, it, vi } from 'vitest'
import {
  applyTheme,
  isThemePreference,
  readThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
  writeThemePreference,
} from './theme'

function readableStorage(value: string | null): Pick<Storage, 'getItem'> {
  return { getItem: vi.fn(() => value) }
}

describe('theme preference', () => {
  it('defaults to system when nothing is stored', () => {
    expect(readThemePreference(readableStorage(null))).toBe('system')
  })

  it.each(['light', 'dark'] as const)('reads the stored %s preference', (preference) => {
    expect(readThemePreference(readableStorage(preference))).toBe(preference)
  })

  it('falls back to system for an unknown stored value', () => {
    expect(readThemePreference(readableStorage('sepia'))).toBe('system')
  })

  it('falls back to system when storage cannot be read', () => {
    const storage: Pick<Storage, 'getItem'> = {
      getItem: vi.fn(() => {
        throw new Error('storage blocked')
      }),
    }

    expect(readThemePreference(storage)).toBe('system')
  })

  it('defaults to system when storage is unavailable', () => {
    expect(readThemePreference(null)).toBe('system')
  })

  it('reports failure when storage is unavailable', () => {
    expect(writeThemePreference(null, 'dark')).toBe(false)
  })

  it('writes the preference under the storage key', () => {
    const storage: Pick<Storage, 'setItem'> = { setItem: vi.fn() }

    expect(writeThemePreference(storage, 'dark')).toBe(true)
    expect(storage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'dark')
  })

  it('reports when storage cannot be written', () => {
    const storage: Pick<Storage, 'setItem'> = {
      setItem: vi.fn(() => {
        throw new Error('storage blocked')
      }),
    }

    expect(writeThemePreference(storage, 'dark')).toBe(false)
  })

  it.each([
    ['light', false, 'light'],
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['dark', true, 'dark'],
    ['system', false, 'light'],
    ['system', true, 'dark'],
  ] as const)('resolves %s with prefers-dark=%s to %s', (preference, prefersDark, expected) => {
    expect(resolveTheme(preference, prefersDark)).toBe(expected)
  })

  it('applies the resolved theme to the root element', () => {
    const root = document.createElement('div')

    applyTheme('dark', root)
    expect(root).toHaveClass('dark')
    expect(root.style.colorScheme).toBe('dark')

    applyTheme('light', root)
    expect(root).not.toHaveClass('dark')
    expect(root.style.colorScheme).toBe('light')
  })

  it('recognises only the three supported preferences', () => {
    expect(isThemePreference('system')).toBe(true)
    expect(isThemePreference('light')).toBe(true)
    expect(isThemePreference('dark')).toBe(true)
    expect(isThemePreference('sepia')).toBe(false)
    expect(isThemePreference(null)).toBe(false)
  })
})
