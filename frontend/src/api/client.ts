export interface ApiErrorBody {
  status: number
  code: string
  message: string
  columnId?: number
  limit?: number
  count?: number
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly columnId?: number
  readonly limit?: number
  readonly count?: number

  constructor(body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = body.status
    this.code = body.code
    this.columnId = body.columnId
    this.limit = body.limit
    this.count = body.count
  }
}

/**
 * The message to show a user for a failed request: the server's own when it
 * sent the standard error body, otherwise the caller's fallback.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback
}

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`
  const entry = document.cookie
    .split('; ')
    .find((candidate) => candidate.startsWith(prefix))
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : undefined
}

function isMutation(method: string | undefined): boolean {
  const normalized = (method ?? 'GET').toUpperCase()
  return (
    normalized !== 'GET' &&
    normalized !== 'HEAD' &&
    normalized !== 'OPTIONS' &&
    normalized !== 'TRACE'
  )
}

let csrfBootstrap: Promise<void> | null = null

/**
 * The CSRF cookie is created lazily by the server. Fetch it once before the
 * first mutation when the browser has no token yet; concurrent mutations share
 * the same bootstrap request.
 */
async function ensureCsrfToken(): Promise<string | undefined> {
  const existing = readCookie('XSRF-TOKEN')
  if (existing) {
    return existing
  }

  if (!csrfBootstrap) {
    csrfBootstrap = fetch('/api/auth/csrf', {
      method: 'GET',
      credentials: 'include',
    })
      .then(async (response) => {
        if (!response.ok) {
          throw await errorFrom(response)
        }
      })
      .finally(() => {
        csrfBootstrap = null
      })
  }

  await csrfBootstrap
  return readCookie('XSRF-TOKEN')
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const csrfToken = isMutation(init?.method) ? await ensureCsrfToken() : undefined
  const isFormData = init?.body instanceof FormData
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(csrfToken ? { 'X-XSRF-TOKEN': csrfToken } : {}),
      ...init?.headers,
    },
  })

  if (!response.ok) {
    throw await errorFrom(response)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

/**
 * Not every error response carries the standard shape (Spring's default body
 * for an unmapped 4xx/5xx has no `code` or `message`). Synthesize one so the
 * UI always has a message to show.
 */
async function errorFrom(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as Partial<ApiErrorBody> | null

  if (body && typeof body.code === 'string' && typeof body.message === 'string') {
    return new ApiError({
      status: response.status,
      code: body.code,
      message: body.message,
      columnId: body.columnId,
      limit: body.limit,
      count: body.count,
    })
  }

  return new ApiError({
    status: response.status,
    code: `HTTP_${response.status}`,
    message: `Request failed (${response.status})`,
  })
}
