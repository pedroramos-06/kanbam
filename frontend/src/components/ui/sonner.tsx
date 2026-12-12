import { CircleCheck, Info, Loader2, OctagonX, TriangleAlert } from 'lucide-react'
import { useSyncExternalStore, type CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

type SonnerTheme = NonNullable<ToasterProps['theme']>

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

function getSnapshot(): SonnerTheme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function getServerSnapshot(): SonnerTheme {
  return 'light'
}

function Toaster({ ...props }: ToasterProps) {
  // Sonner draws its own surface; point it at the same tokens the rest of the
  // app uses and follow the resolved theme instead of the OS preference.
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheck aria-hidden="true" className="size-4" />,
        info: <Info aria-hidden="true" className="size-4" />,
        warning: <TriangleAlert aria-hidden="true" className="size-4" />,
        error: <OctagonX aria-hidden="true" className="size-4" />,
        loading: <Loader2 aria-hidden="true" className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as CSSProperties
      }
      toastOptions={{
        // A toast in an app shell lands in the corner of a working surface, so
        // it takes the control radius rather than the panel one.
        classNames: {
          toast: 'font-sans rounded-md',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
