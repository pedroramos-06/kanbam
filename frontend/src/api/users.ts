import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { bumpAvatarRevisionIfSeen } from '@/lib/avatar'
import { meQueryKey } from './auth'
import { boardsQueryKey } from './boards'
import { apiRequest } from './client'
import type { User } from './types'

export const usersQueryKey = ['users'] as const

export function updateDisplayName(displayName: string): Promise<User> {
  return apiRequest<User>('/api/users/me', {
    method: 'PATCH',
    body: JSON.stringify({ displayName }),
  })
}

export function uploadAvatar(file: File): Promise<User> {
  const body = new FormData()
  body.append('file', file)
  return apiRequest<User>('/api/users/me/avatar', { method: 'PUT', body })
}

export function removeAvatar(): Promise<User> {
  return apiRequest<User>('/api/users/me/avatar', { method: 'DELETE' })
}

export function listUsers(): Promise<User[]> {
  return apiRequest<User[]>('/api/users')
}

export function userAvatarUrl(userId: number): string {
  return `/api/users/${userId}/avatar`
}

export function useUsers() {
  return useQuery({ queryKey: usersQueryKey, queryFn: listUsers })
}

function useProfileMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<User>,
  options: { bustAvatar?: boolean } = {},
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (user) => {
      if (options.bustAvatar && user.avatarUrl) {
        bumpAvatarRevisionIfSeen(user.avatarUrl)
      }
      queryClient.setQueryData(meQueryKey, user)
      void queryClient.invalidateQueries({ queryKey: usersQueryKey })
      void queryClient.invalidateQueries({ queryKey: boardsQueryKey })
    },
  })
}

export function useUpdateProfile() {
  return useProfileMutation(updateDisplayName)
}

export function useUploadAvatar() {
  return useProfileMutation(uploadAvatar, { bustAvatar: true })
}

export function useRemoveAvatar() {
  return useProfileMutation(removeAvatar)
}
