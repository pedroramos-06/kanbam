import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest } from './client'

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response
}

describe('apiRequest', () => {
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

  it('sends credentials but no CSRF header on GET requests', async () => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, []))
    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/api/boards')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.credentials).toBe('include')
    expect(init.headers).not.toHaveProperty('X-XSRF-TOKEN')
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
