import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getMe,
  login,
  logout,
  meQueryKey,
  signup,
  useLogin,
  useLogout,
  useMe,
  useSignup,
} from './auth'
import type { User } from './types'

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

describe('auth API', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  })

  it('signs up with the credentials body and returns the new user', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, user))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      signup({ username: 'pedro', displayName: 'Pedro', password: 'password1' }),
    ).resolves.toEqual(user)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/auth/signup')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect(init.headers).toEqual(
      expect.objectContaining({
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': 'test-csrf-token',
      }),
    )
    expect(JSON.parse(init.body as string)).toEqual({
      username: 'pedro',
      displayName: 'Pedro',
      password: 'password1',
    })
  })

  it('logs in with the credentials body and returns the user', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, user))
    vi.stubGlobal('fetch', fetchMock)

    await expect(login({ username: 'pedro', password: 'password1' })).resolves.toEqual(user)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/auth/login')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({
      username: 'pedro',
      password: 'password1',
    })
  })

  it('logs out with a POST and resolves undefined on 204', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(204, null))
    vi.stubGlobal('fetch', fetchMock)

    await expect(logout()).resolves.toBeUndefined()

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/auth/logout')
    expect(init.method).toBe('POST')
  })

  it('fetches the current user from /api/auth/me', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, user))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getMe()).resolves.toEqual(user)

    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/auth/me')
    expect(init.method).toBeUndefined()
  })
})

describe('auth hooks', () => {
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

  it('useMe loads the current user', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, user)))
    const queryClient = newQueryClient()

    const { result } = renderHook(() => useMe(), {
      wrapper: wrapperFor(queryClient),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(user)
  })

  it('useSignup stores the signed-up user as the current user', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(201, user)))
    const queryClient = newQueryClient()

    const { result } = renderHook(() => useSignup(), {
      wrapper: wrapperFor(queryClient),
    })

    await act(async () => {
      await result.current.mutateAsync({
        username: 'pedro',
        displayName: 'Pedro',
        password: 'password1',
      })
    })

    expect(queryClient.getQueryData(meQueryKey)).toEqual(user)
  })

  it('useLogin stores the logged-in user as the current user', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, user)))
    const queryClient = newQueryClient()

    const { result } = renderHook(() => useLogin(), {
      wrapper: wrapperFor(queryClient),
    })

    await act(async () => {
      await result.current.mutateAsync({ username: 'pedro', password: 'password1' })
    })

    expect(queryClient.getQueryData(meQueryKey)).toEqual(user)
  })

  it('useLogout clears the query cache after the server ends the session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(204, null)))
    const queryClient = newQueryClient()
    queryClient.setQueryData(meQueryKey, user)
    queryClient.setQueryData(['boards'], [{ id: 1, name: 'Product' }])

    const { result } = renderHook(() => useLogout(), {
      wrapper: wrapperFor(queryClient),
    })

    await act(async () => {
      await result.current.mutateAsync()
    })

    expect(queryClient.getQueryData(meQueryKey)).toBeUndefined()
    expect(queryClient.getQueryData(['boards'])).toBeUndefined()
  })
})
