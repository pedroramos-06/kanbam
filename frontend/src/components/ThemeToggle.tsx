import { Monitor, Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  applyTheme,
  getStorage,
  isThemePreference,
  readThemePreference,
  resolveTheme,
  writeThemePreference,
  type ThemePreference,
} from '@/lib/theme'

const options = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
] as const

export default function ThemeToggle() {
  const [preference, setPreference] = useState<ThemePreference>(() =>
    readThemePreference(getStorage()),
  )

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () =>
      applyTheme(resolveTheme(preference, media.matches), document.documentElement)

    update()

    if (preference !== 'system') {
      return
    }

    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [preference])

  const current = options.find((option) => option.value === preference) ?? options[0]
  const CurrentIcon = current.Icon

  function handleChange(value: string) {
    if (!isThemePreference(value)) {
      return
    }

    setPreference(value)
    writeThemePreference(getStorage(), value)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Theme">
          <CurrentIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      {/* Sized to its labels: the default trigger-width rule squashes the
          three options into a 32px icon button's width. */}
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={handleChange}
          aria-label="Theme"
        >
          {options.map(({ value, label, Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon aria-hidden="true" />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
