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

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })

  if (!response.ok) {
    const body = (await response.json()) as ApiErrorBody
    throw new ApiError(body)
  }

  return (await response.json()) as T
}
