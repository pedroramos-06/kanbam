import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest } from './client'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

describe('apiRequest', () => {
  beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/'
  })

  it('returns the parsed JSON body for a 2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, [{ id: 1, name: 'Product' }])))

    await expect(apiRequest('/api/boards')).resolves.toEqual([{ id: 1, name: 'Product' }])
  })

  it('sends credentials and the XSRF cookie as X-XSRF-TOKEN on mutations', async () => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201, { id: 1 }))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/boards', { method: 'POST', body: '{"name":"Board"}' })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.credentials).toBe('include')
    expect(init.headers).toEqual(
      expect.objectContaining({ 'X-XSRF-TOKEN': 'test-csrf-token' }),
    )
  })

  it('bootstraps the CSRF token before the first mutation when the cookie is absent', async () => {
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/auth/csrf' && init?.method === 'GET') {
        document.cookie = 'XSRF-TOKEN=bootstrapped-token; path=/'
        return { ok: true, status: 204 } as unknown as Response
      }
      return jsonResponse(201, { id: 1 })
    })
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/boards', { method: 'POST', body: '{"name":"Board"}' })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [csrfPath, csrfInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(csrfPath).toBe('/api/auth/csrf')
    expect(csrfInit.method).toBe('GET')
    expect(csrfInit.credentials).toBe('include')
    const [path, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect(path).toBe('/api/boards')
    expect(init.credentials).toBe('include')
    expect(init.headers).toEqual(
      expect.objectContaining({ 'X-XSRF-TOKEN': 'bootstrapped-token' }),
    )
  })

  it('surfaces a failed CSRF bootstrap as an ApiError and does not send the mutation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(500, { status: 500, code: 'INTERNAL', message: 'boom' }))
    vi.stubGlobal('fetch', fetchMock)

    const error = (await apiRequest('/api/boards', { method: 'POST' }).catch(
      (caught: unknown) => caught,
    )) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(500)
    expect(error.code).toBe('INTERNAL')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('sends credentials but no CSRF header on GET requests', async () => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, []))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/boards')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.credentials).toBe('include')
    expect(init.headers).not.toHaveProperty('X-XSRF-TOKEN')
  })

  it('does not bootstrap the CSRF token for GET requests when the cookie is absent', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, []))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/boards')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [path] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(path).toBe('/api/boards')
  })

  it('sends credentials but no CSRF header on TRACE requests', async () => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, []))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/boards', { method: 'TRACE' })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.credentials).toBe('include')
    expect(init.headers).not.toHaveProperty('X-XSRF-TOKEN')
  })

  it('throws an ApiError carrying the standard error body for a non-2xx response', async () => {
    const body = {
      status: 409,
      code: 'WIP_LIMIT_EXCEEDED',
      message: "Column 'In Progress' is full (3/3).",
      columnId: 7,
      limit: 3,
      count: 3,
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(409, body)))

    const error = await apiRequest('/api/columns/7/cards', { method: 'POST' }).catch(
      (caught: unknown) => caught,
    )

    expect(error).toBeInstanceOf(ApiError)
    const apiError = error as ApiError
    expect(apiError.status).toBe(409)
    expect(apiError.code).toBe('WIP_LIMIT_EXCEEDED')
    expect(apiError.message).toBe("Column 'In Progress' is full (3/3).")
    expect(apiError.columnId).toBe(7)
    expect(apiError.limit).toBe(3)
    expect(apiError.count).toBe(3)
  })

  it('surfaces a 401 UNAUTHENTICATED error body as an ApiError', async () => {
    const body = {
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Authentication required',
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(401, body)))

    const error = (await apiRequest('/api/auth/me').catch((caught: unknown) => caught)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
    expect(error.code).toBe('UNAUTHENTICATED')
    expect(error.message).toBe('Authentication required')
  })

  it('surfaces a 403 FORBIDDEN error body as an ApiError', async () => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
    const body = {
      status: 403,
      code: 'FORBIDDEN',
      message: 'You do not have access to this board.',
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(403, body)))

    const error = (await apiRequest('/api/boards/1', { method: 'DELETE' }).catch(
      (caught: unknown) => caught,
    )) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(403)
    expect(error.code).toBe('FORBIDDEN')
    expect(error.message).toBe('You do not have access to this board.')
  })

  it('sends multipart FormData without a JSON Content-Type header', async () => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { id: 1 }))
    vi.stubGlobal('fetch', fetchMock)
    const body = new FormData()
    body.append('file', new File(['png'], 'avatar.png', { type: 'image/png' }))

    await apiRequest('/api/users/me/avatar', { method: 'PUT', body })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.headers).not.toHaveProperty('Content-Type')
    expect(init.headers).toEqual(
      expect.objectContaining({ 'X-XSRF-TOKEN': 'test-csrf-token' }),
    )
    expect(init.body).toBe(body)
  })

  it('resolves to undefined for a 204 response without reading a body', async () => {
    const json = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 204, json } as unknown as Response),
    )

    await expect(apiRequest('/api/boards/1')).resolves.toBeUndefined()
    expect(json).not.toHaveBeenCalled()
  })

  it('falls back to a synthesized ApiError when the error body is not the standard shape', async () => {
    const body = {
      timestamp: '2026-12-05T18:28:12.603Z',
      status: 415,
      error: 'Unsupported Media Type',
      path: '/api/boards',
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(415, body)))

    const error = (await apiRequest('/api/boards', { method: 'POST' }).catch(
      (caught: unknown) => caught,
    )) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(415)
    expect(error.code).toBe('HTTP_415')
    expect(error.message).toBe('Request failed (415)')
  })

  it('falls back to a synthesized ApiError when the error body is not JSON', async () => {
    const htmlResponse = {
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Unexpected token <')
      },
    } as unknown as Response
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(htmlResponse))

    const error = (await apiRequest('/api/boards').catch((caught: unknown) => caught)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(502)
    expect(error.code).toBe('HTTP_502')
    expect(error.message).toBe('Request failed (502)')
  })

  it('leaves the optional error fields undefined when the server omits them', async () => {
    const body = {
      status: 404,
      code: 'NOT_FOUND',
      message: 'Board 99 not found',
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(404, body)))

    const error = (await apiRequest('/api/boards/99').catch((caught: unknown) => caught)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.code).toBe('NOT_FOUND')
    expect(error.columnId).toBeUndefined()
    expect(error.limit).toBeUndefined()
    expect(error.count).toBeUndefined()
  })
})
