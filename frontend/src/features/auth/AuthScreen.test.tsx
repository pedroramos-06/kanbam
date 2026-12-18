import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { meQueryKey } from '../../api/auth'
import type { User } from '../../api/types'
import AuthScreen from './AuthScreen'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

const user: User = {
  id: 7,
  username: 'pedro',
  displayName: 'Pedro',
  avatarUrl: null,
}

function renderAuthScreen(props: Partial<Parameters<typeof AuthScreen>[0]> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <AuthScreen {...props} />
    </QueryClientProvider>,
  )

  return { queryClient }
}

describe('AuthScreen', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  })

  it('opens on the login form with a toggle to sign up', () => {
    renderAuthScreen()

    expect(screen.getByRole('radio', { name: 'Log in' })).toBeChecked()
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveFocus()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument()
  })

  it('switches to signup and back without losing the username', () => {
    renderAuthScreen()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))

    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
    expect(screen.getByLabelText('Display name')).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveValue('pedro')
    expect(screen.getByRole('button', { name: 'Sign up' })).toBeInTheDocument()
    expect(screen.getByText('3–30 lowercase letters, digits or underscores.')).toBeInTheDocument()
    expect(screen.getByText('8–72 characters.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Log in' }))

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveValue('pedro')
  })

  it('switches modes with the arrow keys', () => {
    renderAuthScreen()

    const login = screen.getByRole('radio', { name: 'Log in' })
    login.focus()
    fireEvent.keyDown(login, { key: 'ArrowRight' })

    const signup = screen.getByRole('radio', { name: 'Sign up' })
    expect(signup).toBeChecked()
    expect(signup).toHaveFocus()

    fireEvent.keyDown(signup, { key: 'ArrowLeft' })

    expect(screen.getByRole('radio', { name: 'Log in' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Log in' })).toHaveFocus()
  })

  it('logs in with trimmed credentials and stores the user as the current user', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, user))
    vi.stubGlobal('fetch', fetchMock)
    const onAuthenticated = vi.fn()
    const { queryClient } = renderAuthScreen({ onAuthenticated })

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: '  pedro  ' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    await waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toEqual(user))
    expect(onAuthenticated).toHaveBeenCalledTimes(1)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/auth/login')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({
      username: 'pedro',
      password: 'password1',
    })
  })

  it('shows the server generic error when login is rejected and focuses it', async () => {
    const message = 'Invalid username or password'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(401, { status: 401, code: 'INVALID_CREDENTIALS', message }),
      )
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(alert).toHaveFocus()
    expect(screen.getByLabelText('Username')).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('signs up with the trimmed username and display name and stores the user', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, user))
    vi.stubGlobal('fetch', fetchMock)
    const onAuthenticated = vi.fn()
    const { queryClient } = renderAuthScreen({ onAuthenticated })

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: '  pedro  ' } })
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: '  Pedro  ' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    await waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toEqual(user))
    expect(onAuthenticated).toHaveBeenCalledTimes(1)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/auth/signup')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({
      username: 'pedro',
      displayName: 'Pedro',
      password: 'password1',
    })
  })

  it('shows a taken username as a field error and offers switching to login', async () => {
    const message = 'Username is already taken'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(409, { status: 409, code: 'USERNAME_TAKEN', message }),
      )
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Username is already taken.')
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Username')).toHaveFocus()
    expect(screen.getByLabelText('Display name')).not.toHaveAttribute('aria-invalid', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Log in instead' }))

    expect(screen.getByRole('radio', { name: 'Log in' })).toBeChecked()
    expect(screen.getByLabelText('Username')).toHaveValue('pedro')
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument()
  })

  it('maps a server validation message to the field it names with human copy', async () => {
    const message = 'password must be between 8 and 72 characters'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(400, { status: 400, code: 'VALIDATION_FAILED', message }),
      )
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password must be between 8 and 72 characters.',
    )
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Password')).toHaveFocus()
    expect(screen.queryByText('8–72 characters.')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Username')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('maps a display name validation message to the display name field', async () => {
    const message = 'displayName must be between 1 and 60 characters'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(400, { status: 400, code: 'VALIDATION_FAILED', message }),
      )
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Display name must be between 1 and 60 characters.',
    )
    expect(screen.getByLabelText('Display name')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Display name')).toHaveFocus()
    expect(screen.getByLabelText('Display name')).toHaveAttribute(
      'aria-describedby',
      expect.stringContaining('-display-name-error'),
    )
  })

  it('maps a username validation message to the username field', async () => {
    const message = 'username must be 3 to 30 lowercase letters, digits or underscores'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(400, { status: 400, code: 'VALIDATION_FAILED', message }),
      )
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Username must be 3 to 30 lowercase letters, digits or underscores.',
    )
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Username')).toHaveFocus()
  })

  it('rejects an over-long display name on the client', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'a'.repeat(61) },
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(
      screen.getByText('Display name must be between 1 and 60 characters.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Display name')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Display name')).toHaveFocus()
  })

  it('clears a field error when the field changes', async () => {
    const message = 'Username is already taken'
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(409, { status: 409, code: 'USERNAME_TAKEN', message }),
      )
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Username is already taken.')

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro2' } })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Username')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('validates the signup fields on the client before calling the API', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'ab' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByText('Username must be 3 to 30 lowercase letters, digits or underscores.'))
      .toBeInTheDocument()
    expect(screen.getByText('Display name is required.')).toBeInTheDocument()
    expect(screen.getByText('Password must be between 8 and 72 characters.')).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Username')).toHaveFocus()
    expect(screen.queryByText('3–30 lowercase letters, digits or underscores.')).not.toBeInTheDocument()
    expect(screen.queryByText('8–72 characters.')).not.toBeInTheDocument()
  })

  it('validates required login fields on the client before calling the API', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderAuthScreen()

    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByText('Enter your username.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(screen.getByLabelText('Username')).toHaveFocus()
  })

  it('shows a fallback message when the request fails without a server body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderAuthScreen()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not log in.')
    expect(alert).toHaveFocus()
  })

  it('shows the session notice and prefilled username when the session expired', () => {
    renderAuthScreen({
      sessionNotice: 'Your session ended. Log in to continue.',
      initialUsername: 'pedro',
    })

    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session ended. Log in to continue.',
    )
    expect(screen.getByLabelText('Username')).toHaveValue('pedro')
  })

  it('can show and hide the password', () => {
    renderAuthScreen()

    const password = screen.getByLabelText('Password')
    expect(password).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Show password' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))

    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))

    expect(password).toHaveAttribute('type', 'password')
  })

  it('shows progress while the request is in flight', async () => {
    let settleLogin: ((response: Response) => void) | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn().mockReturnValue(
        new Promise<Response>((resolve) => {
          settleLogin = resolve
        }),
      ),
    )
    renderAuthScreen()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Log in' })).toBeDisabled(),
    )
    expect(screen.getByRole('status')).toHaveTextContent('Logging in…')

    fireEvent.submit(screen.getByRole('button', { name: 'Log in' }).closest('form')!)
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1)

    settleLogin?.(jsonResponse(200, user))

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Log in' })).not.toBeDisabled(),
    )
    expect(screen.queryByText('Logging in…')).not.toBeInTheDocument()
  })
})
