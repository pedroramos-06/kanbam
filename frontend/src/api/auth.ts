import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { apiRequest } from './client'
import type { User } from './types'

export const meQueryKey = ['auth', 'me'] as const

/**
 * Mark the session as ended: cached board/user queries that are not being
 * observed are dropped and the current user is explicitly null, so the auth
 * gate returns to the login screen without refetching `/auth/me`. The gate
 * drops any remaining queries once the authenticated views have unmounted.
 */
export function clearAuthenticatedState(queryClient: QueryClient): void {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== 'auth',
    type: 'inactive',
  })
  queryClient.setQueryData(meQueryKey, null)
}

export interface SignupInput {
  username: string
  displayName: string
  password: string
}

export interface LoginInput {
  username: string
  password: string
}

export function signup(input: SignupInput): Promise<User> {
  return apiRequest<User>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function login(input: LoginInput): Promise<User> {
  return apiRequest<User>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function logout(): Promise<void> {
  return apiRequest<void>('/api/auth/logout', { method: 'POST' })
}

export function getMe(): Promise<User> {
  return apiRequest<User>('/api/auth/me')
}

export function useMe() {
  return useQuery<User | null>({
    queryKey: meQueryKey,
    queryFn: getMe,
    retry: false,
    // A replaced avatar keeps the same avatarUrl, so the user object must not be
    // structurally shared away before observers (header/profile) re-render.
    structuralSharing: false,
  })
}

export function useSignup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: signup,
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user)
    },
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: login,
    onSuccess: (user) => {
      queryClient.setQueryData(meQueryKey, user)
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear()
    },
  })
}
