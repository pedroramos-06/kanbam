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
  })

  it('returns the parsed JSON body for a 2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, [{ id: 1, name: 'Product' }])))

    await expect(apiRequest('/api/boards')).resolves.toEqual([{ id: 1, name: 'Product' }])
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
