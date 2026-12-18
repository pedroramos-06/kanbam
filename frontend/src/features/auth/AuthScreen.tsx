import { Check, Eye, EyeOff } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { useLogin, useSignup } from '../../api/auth'
import { ApiError } from '../../api/client'

type Mode = 'login' | 'signup'
type FieldName = 'username' | 'displayName' | 'password'
type FieldErrors = Partial<Record<FieldName, string>>

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/
const USERNAME_TAKEN_MESSAGE = 'Username is already taken.'
const USERNAME_RULE_MESSAGE =
  'Username must be 3 to 30 lowercase letters, digits or underscores.'
const DISPLAY_NAME_RULE_MESSAGE = 'Display name must be between 1 and 60 characters.'
const PASSWORD_RULE_MESSAGE = 'Password must be between 8 and 72 characters.'

interface AuthScreenProps {
  sessionNotice?: string | null
  onAuthenticated?: () => void
  initialUsername?: string
}

function validateFields(
  mode: Mode,
  username: string,
  displayName: string,
  password: string,
): FieldErrors {
  const errors: FieldErrors = {}
  const trimmedUsername = username.trim()

  if (mode === 'login') {
    if (trimmedUsername === '') {
      errors.username = 'Enter your username.'
    }
    if (password === '') {
      errors.password = 'Enter your password.'
    }
    return errors
  }

  if (!USERNAME_PATTERN.test(trimmedUsername.toLowerCase())) {
    errors.username = USERNAME_RULE_MESSAGE
  }

  const trimmedDisplayName = displayName.trim()
  if (trimmedDisplayName === '') {
    errors.displayName = 'Display name is required.'
  } else if (trimmedDisplayName.length > 60) {
    errors.displayName = DISPLAY_NAME_RULE_MESSAGE
  }

  const passwordBytes = new Blob([password]).size
  if (password.length < 8 || password.length > 72 || passwordBytes > 72) {
    errors.password = PASSWORD_RULE_MESSAGE
  }

  return errors
}

function fieldForError(error: ApiError): FieldName | null {
  if (error.code === 'USERNAME_TAKEN') {
    return 'username'
  }
  if (error.code !== 'VALIDATION_FAILED') {
    return null
  }
  const match = /^(username|displayName|password)\b/.exec(error.message)
  return match ? (match[1] as FieldName) : null
}

function humanizeError(error: ApiError, field: FieldName | null): string {
  if (error.code === 'USERNAME_TAKEN') {
    return USERNAME_TAKEN_MESSAGE
  }
  if (error.code === 'VALIDATION_FAILED' && field) {
    if (field === 'username') {
      return USERNAME_RULE_MESSAGE
    }
    if (field === 'displayName') {
      return DISPLAY_NAME_RULE_MESSAGE
    }
    return PASSWORD_RULE_MESSAGE
  }
  return error.message
}

export default function AuthScreen({
  sessionNotice = null,
  onAuthenticated,
  initialUsername = '',
}: AuthScreenProps) {
  const id = useId()
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState(initialUsername)
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [focusTick, setFocusTick] = useState(0)
  const pendingFocus = useRef<FieldName | 'form' | null>(null)
  const login = useLogin()
  const signup = useSignup()
  const pending = login.isPending || signup.isPending

  const headingId = `${id}-heading`
  const usernameId = `${id}-username`
  const usernameHintId = `${id}-username-hint`
  const usernameErrorId = `${id}-username-error`
  const displayNameId = `${id}-display-name`
  const displayNameErrorId = `${id}-display-name-error`
  const passwordId = `${id}-password`
  const passwordHintId = `${id}-password-hint`
  const passwordErrorId = `${id}-password-error`
  const formErrorId = `${id}-form-error`

  useEffect(() => {
    document.getElementById(usernameId)?.focus()
  }, [usernameId])

  useEffect(() => {
    const target = pendingFocus.current
    if (!target) {
      return
    }
    pendingFocus.current = null
    const targetId =
      target === 'form'
        ? formErrorId
        : target === 'username'
          ? usernameId
          : target === 'displayName'
            ? displayNameId
            : passwordId
    document.getElementById(targetId)?.focus()
  }, [focusTick, formErrorId, usernameId, displayNameId, passwordId])

  function requestFocus(target: FieldName | 'form') {
    pendingFocus.current = target
    setFocusTick((tick) => tick + 1)
  }

  function switchMode(next: Mode) {
    setMode(next)
    setFormError(null)
    setFieldErrors({})
    setPassword('')
    setShowPassword(false)
  }

  function clearFieldError(field: FieldName) {
    setFieldErrors((current) => {
      if (!current[field]) {
        return current
      }
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function handleError(error: unknown) {
    if (error instanceof ApiError) {
      const field = fieldForError(error)
      if (field) {
        setFieldErrors({ [field]: humanizeError(error, field) })
        requestFocus(field)
        return
      }
      setFormError(humanizeError(error, null))
      requestFocus('form')
      return
    }
    setFormError(mode === 'login' ? 'Could not log in.' : 'Could not sign up.')
    requestFocus('form')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) {
      return
    }

    const errors = validateFields(mode, username, displayName, password)
    if (Object.keys(errors).length > 0) {
      setFormError(null)
      setFieldErrors(errors)
      const firstField: FieldName = errors.username
        ? 'username'
        : errors.displayName
          ? 'displayName'
          : 'password'
      requestFocus(firstField)
      return
    }

    setFormError(null)
    setFieldErrors({})

    if (mode === 'login') {
      login.mutate(
        { username: username.trim(), password },
        { onSuccess: onAuthenticated, onError: handleError },
      )
    } else {
      signup.mutate(
        {
          username: username.trim(),
          displayName: displayName.trim(),
          password,
        },
        { onSuccess: onAuthenticated, onError: handleError },
      )
    }
  }

  function handleModeKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      event.preventDefault()
      const next: Mode = mode === 'login' ? 'signup' : 'login'
      switchMode(next)
      document.getElementById(`${id}-mode-${next}`)?.focus()
    }
  }

  return (
    <section aria-labelledby={headingId} className="mx-auto mt-12 w-full max-w-sm">
      <div className="rounded-xl border border-border bg-card p-6 shadow-card">
        {sessionNotice ? (
          <p
            role="status"
            className="mb-4 rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground"
          >
            {sessionNotice}
          </p>
        ) : null}

        <ToggleGroup
          type="single"
          value={mode}
          aria-label="Account access"
          disabled={pending}
          onValueChange={(value) => {
            if (value === 'login' || value === 'signup') {
              switchMode(value)
            }
          }}
          onKeyDown={handleModeKeyDown}
          className="w-full"
        >
          <ToggleGroupItem
            id={`${id}-mode-login`}
            value="login"
            className="flex-1 gap-1 data-[state=on]:ring-1 data-[state=on]:ring-primary"
          >
            <Check
              aria-hidden="true"
              className={cn('size-3.5', mode === 'login' ? 'opacity-100' : 'opacity-0')}
            />
            Log in
          </ToggleGroupItem>
          <ToggleGroupItem
            id={`${id}-mode-signup`}
            value="signup"
            className="flex-1 gap-1 data-[state=on]:ring-1 data-[state=on]:ring-primary"
          >
            <Check
              aria-hidden="true"
              className={cn('size-3.5', mode === 'signup' ? 'opacity-100' : 'opacity-0')}
            />
            Sign up
          </ToggleGroupItem>
        </ToggleGroup>

        <h2 id={headingId} className="mt-6 text-lg font-semibold tracking-tight text-foreground">
          {mode === 'login' ? 'Welcome back' : 'Create your account'}
        </h2>

        <form
          className="mt-4 grid gap-4"
          onSubmit={handleSubmit}
          noValidate
          aria-busy={pending}
        >
          <div className="grid gap-1">
            <label htmlFor={usernameId} className="text-sm font-medium text-foreground">
              Username
            </label>
            <Input
              id={usernameId}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value)
                clearFieldError('username')
              }}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              readOnly={pending}
              aria-invalid={fieldErrors.username ? true : undefined}
              aria-describedby={
                fieldErrors.username
                  ? usernameErrorId
                  : mode === 'signup'
                    ? usernameHintId
                    : undefined
              }
            />
            {mode === 'signup' && !fieldErrors.username ? (
              <p id={usernameHintId} className="text-xs text-muted-foreground">
                3–30 lowercase letters, digits or underscores.
              </p>
            ) : null}
            {fieldErrors.username ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p id={usernameErrorId} role="alert" className="text-sm text-destructive">
                  {fieldErrors.username}
                </p>
                {fieldErrors.username === USERNAME_TAKEN_MESSAGE ? (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Log in instead
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {mode === 'signup' ? (
            <div className="grid gap-1">
              <label htmlFor={displayNameId} className="text-sm font-medium text-foreground">
                Display name
              </label>
              <Input
                id={displayNameId}
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value)
                  clearFieldError('displayName')
                }}
                autoComplete="name"
                required
                readOnly={pending}
                aria-invalid={fieldErrors.displayName ? true : undefined}
                aria-describedby={fieldErrors.displayName ? displayNameErrorId : undefined}
              />
              {fieldErrors.displayName ? (
                <p id={displayNameErrorId} role="alert" className="text-sm text-destructive">
                  {fieldErrors.displayName}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-1">
            <label htmlFor={passwordId} className="text-sm font-medium text-foreground">
              Password
            </label>
            <div className="relative">
              <Input
                id={passwordId}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value)
                  clearFieldError('password')
                }}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                readOnly={pending}
                className="pr-10"
                aria-invalid={fieldErrors.password ? true : undefined}
                aria-describedby={
                  fieldErrors.password
                    ? passwordErrorId
                    : mode === 'signup'
                      ? passwordHintId
                      : undefined
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                disabled={pending}
                onClick={() => setShowPassword((value) => !value)}
                className="absolute top-0 right-0"
              >
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
            {mode === 'signup' && !fieldErrors.password ? (
              <p id={passwordHintId} className="text-xs text-muted-foreground">
                8–72 characters.
              </p>
            ) : null}
            {fieldErrors.password ? (
              <p id={passwordErrorId} role="alert" className="text-sm text-destructive">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          {formError ? (
            <p
              id={formErrorId}
              role="alert"
              tabIndex={-1}
              className="rounded-sm text-sm text-destructive focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
            >
              {formError}
            </p>
          ) : null}

          {pending ? (
            <p role="status" className="text-sm text-muted-foreground">
              {mode === 'login' ? 'Logging in…' : 'Signing up…'}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={pending}>
            {mode === 'login' ? 'Log in' : 'Sign up'}
          </Button>
        </form>
      </div>
    </section>
  )
}
