import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetAvatarRevisions } from './lib/avatar'
import App from './App'

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

function emptyResponse(): Response {
  return {
    ok: true,
    status: 204,
    json: async () => null,
  } as unknown as Response
}

const me = {
  id: 7,
  username: 'pedro',
  displayName: 'Pedro',
  avatarUrl: null,
}

const board = {
  id: 1,
  name: 'Product',
  sortMode: 'custom',
  role: 'owner',
  owner: me,
  columns: [{ id: 10, name: 'To Do', wipLimit: 10, cards: [] }],
}

const boardSummary = { id: board.id, name: board.name, sortMode: board.sortMode, role: 'owner', owner: me }

function unauthenticatedResponse(): Response {
  return jsonResponse(
    { status: 401, code: 'UNAUTHENTICATED', message: 'Authentication required' },
    401,
  )
}

function stubAuthenticatedFetch(
  handler: (path: string, init?: RequestInit) => Response | Promise<Response>,
) {
  const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') {
      return Promise.resolve(jsonResponse(me))
    }
    return Promise.resolve(handler(path, init))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('App', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    resetAvatarRevisions()
  })

  it('renders the application heading and the board list when authenticated', async () => {
    stubAuthenticatedFetch((path) =>
      path === '/api/boards' ? jsonResponse([]) : jsonResponse([]),
    )

    render(<App />)

    expect(screen.getByRole('heading', { name: 'Kanban' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
    expect(screen.getByText('Pedro')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Profile: Pedro' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
  })

  it('opens the board view when a board is selected', async () => {
    const fetchMock = stubAuthenticatedFetch((path) =>
      jsonResponse(path === '/api/boards' ? [boardSummary] : board),
    )

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))

    expect(await screen.findByRole('heading', { name: 'Product' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/boards/1', expect.anything())
  })

  it('returns to the board list when Back to boards is selected', async () => {
    stubAuthenticatedFetch((path) =>
      jsonResponse(path === '/api/boards' ? [boardSummary] : board),
    )

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))
    await screen.findByRole('heading', { name: 'Product' })

    fireEvent.click(screen.getByRole('button', { name: 'Back to boards' }))

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
  })

  it('deletes the board from its view and returns to the list without it', async () => {
    let deleted = false
    const fetchMock = stubAuthenticatedFetch((path, init) => {
      const method = init?.method ?? 'GET'
      if (path === '/api/boards' && method === 'GET') {
        return jsonResponse(deleted ? [] : [boardSummary])
      }
      if (path === '/api/boards/1' && method === 'GET') {
        return jsonResponse(board)
      }
      if (path === '/api/boards/1' && method === 'DELETE') {
        deleted = true
        return emptyResponse()
      }
      return jsonResponse([])
    })

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))
    await screen.findByRole('heading', { name: 'Product' })

    fireEvent.click(screen.getByRole('button', { name: 'Delete board' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete board?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete board' }))

    const heading = await screen.findByRole('heading', { name: 'Boards' })
    expect(await screen.findByText('No boards yet.')).toBeInTheDocument()
    // Focus follows the user to the list instead of falling to <body>.
    await waitFor(() => expect(document.activeElement).toBe(heading))

    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
    )
    expect(deleteCall?.[0]).toBe('/api/boards/1')
  })

  it('calls GET /api/auth/me on load and shows login when unauthenticated', async () => {
    const fetchMock = vi.fn().mockImplementation((path: string) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(unauthenticatedResponse())
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', expect.anything())
    expect(screen.queryByRole('heading', { name: 'Boards' })).not.toBeInTheDocument()
  })

  it('logs in successfully and shows the board list', async () => {
    const fetchMock = vi.fn().mockImplementation((path: string) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(unauthenticatedResponse())
      }
      if (path === '/api/auth/login') {
        return Promise.resolve(jsonResponse(me))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    await screen.findByRole('heading', { name: 'Welcome back' })
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
    expect(screen.getByText('Pedro')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Welcome back' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Boards' })).toHaveFocus(),
    )
  })

  it('signs up successfully and shows the board list', async () => {
    const fetchMock = vi.fn().mockImplementation((path: string) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(unauthenticatedResponse())
      }
      if (path === '/api/auth/signup') {
        return Promise.resolve(jsonResponse(me, 201))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    await screen.findByRole('heading', { name: 'Welcome back' })
    fireEvent.click(screen.getByRole('radio', { name: 'Sign up' }))
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
    expect(screen.getByText('Pedro')).toBeInTheDocument()
  })

  it('logs out through the API, clears the session and returns to login', async () => {
    let loggedOut = false
    const fetchMock = vi.fn().mockImplementation((path: string) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(loggedOut ? unauthenticatedResponse() : jsonResponse(me))
      }
      if (path === '/api/auth/logout') {
        loggedOut = true
        return Promise.resolve(emptyResponse())
      }
      if (path === '/api/auth/login') {
        loggedOut = false
        return Promise.resolve(jsonResponse(me))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.anything())

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
  })

  it('returns to login and clears cached data when a later API call gets a 401', async () => {
    let signedIn = true
    let boardLoads = 0
    const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(signedIn ? jsonResponse(me) : unauthenticatedResponse())
      }
      if (path === '/api/auth/login') {
        signedIn = true
        return Promise.resolve(jsonResponse(me))
      }
      if (path === '/api/boards') {
        return Promise.resolve(jsonResponse([boardSummary]))
      }
      if (path === '/api/boards/1' && (init?.method ?? 'GET') === 'GET') {
        boardLoads += 1
        if (boardLoads === 1) {
          signedIn = false
          return Promise.resolve(unauthenticatedResponse())
        }
        return Promise.resolve(jsonResponse(board))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session ended. Log in to continue.',
    )
    expect(screen.getByLabelText('Username')).toHaveValue('pedro')
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pedro' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))
    expect(await screen.findByRole('heading', { name: 'Product' })).toBeInTheDocument()
    expect(boardLoads).toBe(2)
  })

  it('returns to login when a mutation gets a 401', async () => {
    const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(jsonResponse(me))
      }
      if (path === '/api/boards' && init?.method === 'POST') {
        return Promise.resolve(unauthenticatedResponse())
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    await screen.findByRole('heading', { name: 'Boards' })
    fireEvent.change(screen.getByLabelText('Board name'), { target: { value: 'Product' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session ended. Log in to continue.',
    )
  })

  it('shows a 403 message from the server', async () => {
    const message = 'You do not have access to this board.'
    const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(jsonResponse(me))
      }
      if (path === '/api/boards' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse({ status: 403, code: 'FORBIDDEN', message }, 403),
        )
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    await screen.findByRole('heading', { name: 'Boards' })
    fireEvent.change(screen.getByLabelText('Board name'), { target: { value: 'Product' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create board' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('heading', { name: 'Boards' })).toBeInTheDocument()
  })

  it('shows a session error when /api/auth/me fails and retries it', async () => {
    let attempts = 0
    const fetchMock = vi.fn().mockImplementation((path: string) => {
      if (path === '/api/auth/me') {
        attempts += 1
        if (attempts === 1) {
          return Promise.reject(new TypeError('Failed to fetch'))
        }
        return Promise.resolve(jsonResponse(me))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not check your session.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
    expect(attempts).toBe(2)
  })

  it('shows the server message when logout fails', async () => {
    const message = 'Could not log out right now.'
    const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(jsonResponse(me))
      }
      if (path === '/api/auth/logout' && init?.method === 'POST') {
        return Promise.resolve(jsonResponse({ status: 500, code: 'INTERNAL', message }, 500))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    await screen.findByRole('heading', { name: 'Boards' })
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))

    const notifications = await screen.findByRole('region', { name: /Notifications/ })
    expect(await within(notifications).findByText(message)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
  })

  it('opens the profile screen from the header and returns to the boards list', async () => {
    stubAuthenticatedFetch((path) => jsonResponse(path === '/api/boards' ? [] : []))

    render(<App />)

    await screen.findByRole('heading', { name: 'Boards' })
    fireEvent.click(screen.getByRole('button', { name: 'Profile: Pedro' }))

    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Profile' })).toHaveFocus()
    expect(screen.getByText('@pedro')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Back to boards' }))

    expect(await screen.findByRole('heading', { name: 'Boards' })).toBeInTheDocument()
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Profile: Pedro' }),
      ),
    )
  })

  it('opens the profile from a board view and returns to the same board', async () => {
    const fetchMock = stubAuthenticatedFetch((path) =>
      jsonResponse(path === '/api/boards' ? [boardSummary] : board),
    )

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Product' }))
    expect(await screen.findByRole('heading', { name: 'Product' })).toBeInTheDocument()

    const profileButton = screen.getByRole('button', { name: 'Profile: Pedro' })
    fireEvent.click(profileButton)
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(profileButton).toHaveAttribute('aria-current', 'page')

    fireEvent.click(screen.getByRole('button', { name: 'Back to boards' }))

    expect(await screen.findByRole('heading', { name: 'Product' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Boards' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Profile: Pedro' }),
      ),
    )
    expect(fetchMock).toHaveBeenCalledWith('/api/boards/1', expect.anything())
  })

  it('updates the header display name after saving the profile', async () => {
    const updated = { ...me, displayName: 'Pedro Updated' }
    const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/api/auth/me') {
        return Promise.resolve(jsonResponse(me))
      }
      if (path === '/api/users/me' && init?.method === 'PATCH') {
        return Promise.resolve(jsonResponse(updated))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Profile: Pedro' }))
    await screen.findByRole('heading', { name: 'Profile' })
    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'Pedro Updated' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Display name saved.')
    expect(
      await screen.findByRole('button', { name: 'Profile: Pedro Updated' }),
    ).toBeInTheDocument()
    const patchCall = fetchMock.mock.calls.find(
      ([path, init]) => path === '/api/users/me' && (init as RequestInit)?.method === 'PATCH',
    )
    expect(patchCall?.[0]).toBe('/api/users/me')
  })

  it('updates the header avatar after uploading and removing it in the profile', async () => {
    const uploaded = { ...me, avatarUrl: '/api/users/7/avatar' }
    const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (path === '/api/auth/me') {
        return Promise.resolve(jsonResponse(me))
      }
      if (path === '/api/users/me/avatar' && method === 'PUT') {
        return Promise.resolve(jsonResponse(uploaded))
      }
      if (path === '/api/users/me/avatar' && method === 'DELETE') {
        return Promise.resolve(jsonResponse(me))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: 'Profile: Pedro' }))
    await screen.findByRole('heading', { name: 'Profile' })
    fireEvent.change(screen.getByLabelText('Avatar image'), {
      target: {
        files: [new File(['png'], 'avatar.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Upload avatar' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Avatar updated.')
    await waitFor(() => {
      const headerProfile = screen.getByRole('button', { name: 'Profile: Pedro' })
      expect(within(headerProfile).getByRole('img', { name: 'Pedro avatar' })).toHaveAttribute(
        'src',
        '/api/users/7/avatar',
      )
    })

    fireEvent.click(screen.getByRole('button', { name: 'Remove avatar' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Avatar removed.')
    await waitFor(() => {
      const headerProfile = screen.getByRole('button', { name: 'Profile: Pedro' })
      expect(within(headerProfile).getByRole('img', { name: 'Pedro avatar' })).toHaveTextContent(
        'PE',
      )
    })
  })

  it('refreshes the header image when an uploaded avatar is replaced', async () => {
    const withAvatar = { ...me, avatarUrl: '/api/users/7/avatar' }
    const fetchMock = vi.fn().mockImplementation((path: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (path === '/api/auth/me') {
        return Promise.resolve(jsonResponse({ ...withAvatar }))
      }
      if (path === '/api/users/me/avatar' && method === 'PUT') {
        return Promise.resolve(jsonResponse({ ...withAvatar }))
      }
      return Promise.resolve(jsonResponse([]))
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<App />)

    const headerProfile = await screen.findByRole('button', { name: 'Profile: Pedro' })
    expect(within(headerProfile).getByRole('img', { name: 'Pedro avatar' })).toHaveAttribute(
      'src',
      '/api/users/7/avatar',
    )
    fireEvent.click(headerProfile)
    await screen.findByRole('heading', { name: 'Profile' })
    fireEvent.change(screen.getByLabelText('Avatar image'), {
      target: {
        files: [new File(['png'], 'replacement.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Upload avatar' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Avatar updated.')
    await waitFor(() => {
      const profileControl = screen.getByRole('button', { name: 'Profile: Pedro' })
      expect(within(profileControl).getByRole('img', { name: 'Pedro avatar' })).toHaveAttribute(
        'src',
        '/api/users/7/avatar?v=1',
      )
    })
  })
})
