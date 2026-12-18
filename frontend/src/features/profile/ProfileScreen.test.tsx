import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMe, meQueryKey } from '../../api/auth'
import type { User } from '../../api/types'
import ProfileScreen from './ProfileScreen'

const user: User = {
  id: 7,
  username: 'pedro',
  displayName: 'Pedro Ramos',
  avatarUrl: null,
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

function ProfileHarness({
  fallbackUser,
  onBack,
}: {
  fallbackUser: User
  onBack: () => void
}) {
  const me = useQuery({
    queryKey: meQueryKey,
    queryFn: getMe,
    initialData: fallbackUser,
    staleTime: Infinity,
    retry: false,
  })
  return <ProfileScreen user={me.data} onBack={onBack} />
}

function renderProfile(
  userOverrides: Partial<User> = {},
  onBack = vi.fn(),
) {
  const currentUser = { ...user, ...userOverrides }
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  queryClient.setQueryData(meQueryKey, currentUser)
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ProfileHarness fallbackUser={currentUser} onBack={onBack} />
    </QueryClientProvider>,
  )
  return { ...view, onBack, queryClient, currentUser }
}

function pngFile(name = 'avatar.png', size = 4): File {
  const bytes = new Uint8Array(size)
  bytes.set([0x89, 0x50, 0x4e, 0x47], 0)
  return new File([bytes], name, { type: 'image/png' })
}

describe('ProfileScreen', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows the display name, username, initials and labelled back control', () => {
    const { onBack } = renderProfile()

    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Profile' })).toHaveFocus()
    expect(screen.getByText('Pedro Ramos')).toBeInTheDocument()
    expect(screen.getByText('@pedro')).toBeInTheDocument()
    expect(screen.getByText('PR')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Pedro Ramos avatar' })).toHaveTextContent('PR')
    expect(screen.queryByRole('button', { name: 'Remove avatar' })).not.toBeInTheDocument()

    const back = screen.getByRole('button', { name: 'Back to boards' })
    expect(back).toHaveTextContent('Back to boards')
    fireEvent.click(back)
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('uses a placeholder when the name is blank', () => {
    renderProfile({ displayName: '   ', username: '   ' })

    expect(screen.getByText('?')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'User avatar' })).toHaveTextContent('?')
  })

  it('shows the uploaded avatar image when present', () => {
    renderProfile({ avatarUrl: '/api/users/7/avatar' })

    expect(document.querySelector('img')).toHaveAttribute('src', '/api/users/7/avatar')
    expect(screen.getByRole('img', { name: 'Pedro Ramos avatar' })).toHaveAttribute(
      'src',
      '/api/users/7/avatar',
    )
  })

  it('keeps a long display name fully visible', () => {
    const longName = 'Maximiliana Alexandra Featherstonehaugh the Third'
    renderProfile({ displayName: longName })

    expect(screen.getByText(longName)).toBeInTheDocument()
  })

  it('saves a trimmed display name, updates the preview and cache, and announces success', async () => {
    const updated = { ...user, displayName: 'Pedro R.' }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, updated))
    vi.stubGlobal('fetch', fetchMock)
    const { queryClient } = renderProfile()

    const input = screen.getByLabelText('Display name')
    expect(input).toHaveValue('Pedro Ramos')
    fireEvent.change(input, { target: { value: '  Pedro R.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Display name saved.')
    expect(await screen.findByText('Pedro R.')).toBeInTheDocument()
    expect(screen.getByLabelText('Display name')).toHaveValue('Pedro R.')
    expect(screen.getByRole('img', { name: 'Pedro R. avatar' })).toHaveTextContent('PR')
    expect(queryClient.getQueryData(meQueryKey)).toEqual(updated)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/users/me')
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe(JSON.stringify({ displayName: 'Pedro R.' }))
  })

  it('rejects a blank display name on the client and focuses the field', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderProfile()

    const input = screen.getByLabelText('Display name')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Display name is required.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a display name longer than 60 characters on the client', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderProfile()

    const input = screen.getByLabelText('Display name')
    expect(input).toHaveAttribute('maxlength', '60')
    fireEvent.change(input, { target: { value: 'a'.repeat(61) } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Display name must be between 1 and 60 characters.',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows server validation errors for the display name and focuses the field', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(400, {
          status: 400,
          code: 'VALIDATION_FAILED',
          message: 'displayName must be between 1 and 60 characters',
        }),
      ),
    )
    renderProfile()

    const input = screen.getByLabelText('Display name')
    fireEvent.change(input, { target: { value: 'Ada' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Display name must be between 1 and 60 characters.',
    )
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveFocus()
    expect(screen.getByText('Pedro Ramos')).toBeInTheDocument()
  })

  it('shows a server failure message for display name updates and keeps the typed value', async () => {
    const message = 'Profile updates are unavailable right now.'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(500, { status: 500, code: 'INTERNAL', message }),
      ),
    )
    renderProfile()

    const input = screen.getByLabelText('Display name')
    fireEvent.change(input, { target: { value: 'Ada' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(input).toHaveValue('Ada')
  })

  it('shows pending feedback while saving the display name', async () => {
    let resolveFetch: (response: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn().mockReturnValue(
        new Promise<Response>((resolve) => {
          resolveFetch = resolve
        }),
      ),
    )
    renderProfile()

    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Ada' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Saving…')

    resolveFetch(jsonResponse(200, { ...user, displayName: 'Ada' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Display name saved.')
  })

  it('shows avatar hints, accepts the allowed types and disables upload until a file is chosen', () => {
    renderProfile()

    expect(screen.getByText('PNG, JPEG or WebP, up to 2 MB.')).toBeInTheDocument()
    const input = screen.getByLabelText('Avatar image')
    expect(input).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp')
    expect(screen.getByRole('button', { name: 'Upload avatar' })).toBeDisabled()
  })

  it('rejects a wrong file type, empty file and oversized file on the client', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderProfile()

    const input = screen.getByLabelText('Avatar image')
    const upload = screen.getByRole('button', { name: 'Upload avatar' })

    fireEvent.change(input, {
      target: { files: [new File(['gif'], 'avatar.gif', { type: 'image/gif' })] },
    })
    fireEvent.click(upload)
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a PNG, JPEG or WebP image.')

    fireEvent.change(input, {
      target: { files: [new File([], 'empty.png', { type: 'image/png' })] },
    })
    fireEvent.click(upload)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The image is empty. Choose another file.',
    )

    fireEvent.change(input, {
      target: { files: [pngFile('big.png', 2 * 1024 * 1024 + 1)] },
    })
    fireEvent.click(upload)
    expect(screen.getByRole('alert')).toHaveTextContent('The image must be 2 MB or smaller.')
    expect(input).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uploads the selected avatar, updates the preview and cache, and clears the input', async () => {
    const updated = { ...user, avatarUrl: '/api/users/7/avatar' }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, updated))
    vi.stubGlobal('fetch', fetchMock)
    const { queryClient } = renderProfile()

    const file = pngFile()
    const input = screen.getByLabelText('Avatar image')
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload avatar' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Avatar updated.')
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Pedro Ramos avatar' })).toHaveAttribute(
        'src',
        '/api/users/7/avatar',
      ),
    )
    expect(await screen.findByRole('button', { name: 'Remove avatar' })).toBeInTheDocument()
    expect(input).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Upload avatar' })).toBeDisabled()
    expect(input).toHaveFocus()
    expect(queryClient.getQueryData(meQueryKey)).toEqual(updated)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/users/me/avatar')
    expect(init.method).toBe('PUT')
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get('file')).toBe(file)
  })

  it('shows server errors from avatar upload and keeps the chosen file', async () => {
    const message = 'Avatar file must be a PNG, JPEG or WebP image'
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(400, { status: 400, code: 'VALIDATION_FAILED', message }),
    )
    vi.stubGlobal('fetch', fetchMock)
    renderProfile()

    const input = screen.getByLabelText('Avatar image')
    fireEvent.change(input, { target: { files: [pngFile()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload avatar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(input).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Upload avatar' })).toBeEnabled()
    expect(screen.getByRole('img', { name: 'Pedro Ramos avatar' })).toHaveTextContent('PR')
  })

  it('removes the uploaded avatar and returns to the initials fallback', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, user))
    vi.stubGlobal('fetch', fetchMock)
    const { queryClient } = renderProfile({ avatarUrl: '/api/users/7/avatar' })

    fireEvent.click(screen.getByRole('button', { name: 'Remove avatar' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Avatar removed.')
    await waitFor(() => {
      const fallback = screen.getByRole('img', { name: 'Pedro Ramos avatar' })
      expect(fallback).toHaveTextContent('PR')
      expect(fallback).not.toHaveAttribute('src')
    })
    expect(screen.queryByRole('button', { name: 'Remove avatar' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Avatar image')).toHaveFocus()
    expect(queryClient.getQueryData(meQueryKey)).toEqual(user)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/users/me/avatar')
    expect(init.method).toBe('DELETE')
  })

  it('shows server errors when removing the avatar fails', async () => {
    const message = 'Could not remove the avatar right now.'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(500, { status: 500, code: 'INTERNAL', message }),
      ),
    )
    renderProfile({ avatarUrl: '/api/users/7/avatar' })

    fireEvent.click(screen.getByRole('button', { name: 'Remove avatar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: 'Remove avatar' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Pedro Ramos avatar' })).toHaveAttribute(
      'src',
      '/api/users/7/avatar',
    )
  })

  it('shows pending feedback while uploading and removing the avatar', async () => {
    let resolveUpload: (response: Response) => void = () => {}
    let resolveRemove: (response: Response) => void = () => {}
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveUpload = resolve
        }),
      )
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveRemove = resolve
        }),
      )
    vi.stubGlobal('fetch', fetchMock)
    renderProfile()

    const input = screen.getByLabelText('Avatar image')
    fireEvent.change(input, { target: { files: [pngFile()] } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload avatar' }))

    expect(screen.getByRole('button', { name: 'Upload avatar' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Uploading…')

    resolveUpload(jsonResponse(200, { ...user, avatarUrl: '/api/users/7/avatar' }))
    const remove = await screen.findByRole('button', { name: 'Remove avatar' })

    fireEvent.click(remove)
    expect(await screen.findByText('Removing…')).toBeInTheDocument()
    expect(remove).toBeDisabled()

    resolveRemove(jsonResponse(200, user))
    expect(await screen.findByRole('status')).toHaveTextContent('Avatar removed.')
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remove avatar' })).not.toBeInTheDocument(),
    )
  })
})
