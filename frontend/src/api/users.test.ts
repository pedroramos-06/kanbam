import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { meQueryKey } from './auth'
import type { User } from './types'
import {
  listUsers,
  removeAvatar,
  updateDisplayName,
  uploadAvatar,
  userAvatarUrl,
  usersQueryKey,
  useRemoveAvatar,
  useUpdateProfile,
  useUploadAvatar,
  useUsers,
} from './users'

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

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children)
  }
}

describe('users API', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  })

  it('updates the display name with PATCH /api/users/me', async () => {
    const updated = { ...user, displayName: 'Pedro R.' }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, updated))
    vi.stubGlobal('fetch', fetchMock)

    await expect(updateDisplayName('Pedro R.')).resolves.toEqual(updated)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/users/me')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ displayName: 'Pedro R.' })
  })

  it('uploads the avatar as multipart FormData with field file', async () => {
    const uploaded = { ...user, avatarUrl: '/api/users/7/avatar' }
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, uploaded))
    vi.stubGlobal('fetch', fetchMock)
    const file = new File(['png'], 'avatar.png', { type: 'image/png' })

    await expect(uploadAvatar(file)).resolves.toEqual(uploaded)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/users/me/avatar')
    expect(init.method).toBe('PUT')
    expect(init.headers).not.toHaveProperty('Content-Type')
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get('file')).toBe(file)
  })

  it('removes the avatar with DELETE /api/users/me/avatar', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, user))
    vi.stubGlobal('fetch', fetchMock)

    await expect(removeAvatar()).resolves.toEqual(user)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/users/me/avatar')
    expect(init.method).toBe('DELETE')
  })

  it('lists all users from GET /api/users', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, [user]))
    vi.stubGlobal('fetch', fetchMock)

    await expect(listUsers()).resolves.toEqual([user])

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/users')
    expect(init.method).toBeUndefined()
  })

  it('builds the avatar URL for a user id', () => {
    expect(userAvatarUrl(7)).toBe('/api/users/7/avatar')
  })
})

describe('users hooks', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  })

  function newQueryClient() {
    return new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })
  }

  it('useUsers loads the user list', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, [user])))
    const queryClient = newQueryClient()

    const { result } = renderHook(() => useUsers(), {
      wrapper: wrapperFor(queryClient),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([user])
  })

  it('useUpdateProfile updates the current user and invalidates user and board queries', async () => {
    const updated = { ...user, displayName: 'Pedro R.' }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, updated)))
    const queryClient = newQueryClient()
    queryClient.setQueryData(meQueryKey, user)
    queryClient.setQueryData(usersQueryKey, [user])
    queryClient.setQueryData(['boards'], [{ id: 1, name: 'Product' }])

    const { result } = renderHook(() => useUpdateProfile(), {
      wrapper: wrapperFor(queryClient),
    })

    await act(async () => {
      await result.current.mutateAsync('Pedro R.')
    })

    expect(queryClient.getQueryData(meQueryKey)).toEqual(updated)
    await waitFor(() =>
      expect(queryClient.getQueryState(usersQueryKey)?.isInvalidated).toBe(true),
    )
    expect(queryClient.getQueryState(['boards'])?.isInvalidated).toBe(true)
  })

  it('useUploadAvatar updates the current user and invalidates user and board queries', async () => {
    const updated = { ...user, avatarUrl: '/api/users/7/avatar' }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, updated)))
    const queryClient = newQueryClient()
    queryClient.setQueryData(meQueryKey, user)
    queryClient.setQueryData(usersQueryKey, [user])
    queryClient.setQueryData(['boards'], [{ id: 1, name: 'Product' }])

    const { result } = renderHook(() => useUploadAvatar(), {
      wrapper: wrapperFor(queryClient),
    })

    await act(async () => {
      await result.current.mutateAsync(new File(['png'], 'avatar.png', { type: 'image/png' }))
    })

    expect(queryClient.getQueryData(meQueryKey)).toEqual(updated)
    await waitFor(() =>
      expect(queryClient.getQueryState(usersQueryKey)?.isInvalidated).toBe(true),
    )
    expect(queryClient.getQueryState(['boards'])?.isInvalidated).toBe(true)
  })

  it('useRemoveAvatar updates the current user and invalidates user and board queries', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, user)))
    const queryClient = newQueryClient()
    queryClient.setQueryData(meQueryKey, { ...user, avatarUrl: '/api/users/7/avatar' })
    queryClient.setQueryData(usersQueryKey, [user])
    queryClient.setQueryData(['boards'], [{ id: 1, name: 'Product' }])

    const { result } = renderHook(() => useRemoveAvatar(), {
      wrapper: wrapperFor(queryClient),
    })

    await act(async () => {
      await result.current.mutateAsync()
    })

    expect(queryClient.getQueryData(meQueryKey)).toEqual(user)
    await waitFor(() =>
      expect(queryClient.getQueryState(usersQueryKey)?.isInvalidated).toBe(true),
    )
    expect(queryClient.getQueryState(['boards'])?.isInvalidated).toBe(true)
  })
})
