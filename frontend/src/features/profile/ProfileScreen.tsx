import { ArrowLeft, Trash2, Upload } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError, apiErrorMessage } from '../../api/client'
import type { User } from '../../api/types'
import { useRemoveAvatar, useUpdateProfile, useUploadAvatar } from '../../api/users'

interface ProfileScreenProps {
  user: User
  onBack: () => void
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const DISPLAY_NAME_RULE_MESSAGE = 'Display name must be between 1 and 60 characters.'

function displayNameErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
    return DISPLAY_NAME_RULE_MESSAGE
  }
  return apiErrorMessage(error, 'Could not update your display name.')
}

function validateAvatarFile(file: File): string | null {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
    return 'Choose a PNG, JPEG or WebP image.'
  }
  if (file.size === 0) {
    return 'The image is empty. Choose another file.'
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return 'The image must be 2 MB or smaller.'
  }
  return null
}

export default function ProfileScreen({ user, onBack }: ProfileScreenProps) {
  const id = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState(user.displayName)
  const [nameError, setNameError] = useState<string | null>(null)
  const [nameStatus, setNameStatus] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [avatarStatus, setAvatarStatus] = useState<string | null>(null)

  const updateProfile = useUpdateProfile()
  const uploadAvatar = useUploadAvatar()
  const removeAvatar = useRemoveAvatar()
  const avatarBusy = uploadAvatar.isPending || removeAvatar.isPending

  const nameId = `${id}-display-name`
  const nameErrorId = `${id}-display-name-error`
  const fileId = `${id}-avatar-file`
  const fileHintId = `${id}-avatar-hint`
  const avatarErrorId = `${id}-avatar-error`

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  function handleDisplayNameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (updateProfile.isPending) {
      return
    }

    const trimmed = displayName.trim()
    if (trimmed === '') {
      setNameError('Display name is required.')
      setNameStatus(null)
      setAvatarStatus(null)
      nameInputRef.current?.focus()
      return
    }
    if (trimmed.length > 60) {
      setNameError(DISPLAY_NAME_RULE_MESSAGE)
      setNameStatus(null)
      setAvatarStatus(null)
      nameInputRef.current?.focus()
      return
    }

    setNameError(null)
    setNameStatus(null)
    setAvatarStatus(null)
    updateProfile.mutate(trimmed, {
      onSuccess: (updated) => {
        setDisplayName(updated.displayName)
        setNameStatus('Display name saved.')
        nameInputRef.current?.focus()
      },
      onError: (error) => {
        setNameError(displayNameErrorMessage(error))
        nameInputRef.current?.focus()
      },
    })
  }

  function handleFileChange(file: File | null) {
    setAvatarFile(file)
    setAvatarError(null)
    setAvatarStatus(null)
  }

  function handleAvatarUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (avatarBusy) {
      return
    }
    if (!avatarFile) {
      setAvatarError('Choose an image to upload.')
      setAvatarStatus(null)
      setNameStatus(null)
      fileInputRef.current?.focus()
      return
    }

    const validationError = validateAvatarFile(avatarFile)
    if (validationError) {
      setAvatarError(validationError)
      setAvatarStatus(null)
      setNameStatus(null)
      fileInputRef.current?.focus()
      return
    }

    setAvatarError(null)
    setAvatarStatus(null)
    setNameStatus(null)
    uploadAvatar.mutate(avatarFile, {
      onSuccess: (updated) => {
        setAvatarFile(null)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
        setAvatarStatus(updated.avatarUrl ? 'Avatar updated.' : 'Avatar removed.')
        fileInputRef.current?.focus()
      },
      onError: (error) => {
        setAvatarError(apiErrorMessage(error, 'Could not update the avatar.'))
        fileInputRef.current?.focus()
      },
    })
  }

  function handleRemoveAvatar() {
    if (avatarBusy) {
      return
    }
    setAvatarError(null)
    setAvatarStatus(null)
    setNameStatus(null)
    removeAvatar.mutate(undefined, {
      onSuccess: () => {
        setAvatarStatus('Avatar removed.')
        fileInputRef.current?.focus()
      },
      onError: (error) => {
        setAvatarError(apiErrorMessage(error, 'Could not remove the avatar.'))
        fileInputRef.current?.focus()
      },
    })
  }

  return (
    <section aria-labelledby="profile-heading" className="mt-12">
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          Back to boards
        </Button>
        <h2
          ref={headingRef}
          id="profile-heading"
          tabIndex={-1}
          className="rounded-sm text-2xl font-semibold tracking-tight text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
        >
          Profile
        </h2>
      </div>

      <div className="mt-4 grid max-w-md gap-6 rounded-xl border border-border bg-card p-6 shadow-card">
        <div className="flex items-center gap-4">
          <Avatar user={user} size="lg" />
          <div className="min-w-0">
            <p className="break-words text-base font-medium text-foreground">
              {user.displayName}
            </p>
            <p className="truncate text-sm text-muted-foreground">@{user.username}</p>
          </div>
        </div>

        <form
          className="grid gap-3"
          onSubmit={handleDisplayNameSubmit}
          noValidate
          aria-busy={updateProfile.isPending}
        >
          <div className="grid gap-1">
            <label htmlFor={nameId} className="text-sm font-medium text-foreground">
              Display name
            </label>
            <Input
              ref={nameInputRef}
              id={nameId}
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value)
                setNameError(null)
                setNameStatus(null)
              }}
              autoComplete="name"
              maxLength={60}
              required
              readOnly={updateProfile.isPending}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? nameErrorId : undefined}
            />
            {nameError ? (
              <p id={nameErrorId} role="alert" className="text-sm text-destructive">
                {nameError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={updateProfile.isPending}>
              Save changes
            </Button>
            {updateProfile.isPending || nameStatus ? (
              <p role="status" className="text-sm text-muted-foreground">
                {updateProfile.isPending ? 'Saving…' : nameStatus}
              </p>
            ) : null}
          </div>
        </form>

        <form
          className="grid gap-3"
          onSubmit={handleAvatarUpload}
          noValidate
          aria-busy={avatarBusy}
        >
          <div className="grid gap-1">
            <label htmlFor={fileId} className="text-sm font-medium text-foreground">
              Avatar image
            </label>
            <Input
              ref={fileInputRef}
              id={fileId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
              aria-invalid={avatarError ? true : undefined}
              aria-describedby={
                avatarError ? `${fileHintId} ${avatarErrorId}` : fileHintId
              }
              className="h-auto cursor-pointer py-1.5 file:mr-3 file:rounded-sm file:border-0 file:bg-muted file:px-2 file:py-1 file:text-sm file:font-medium file:text-foreground hover:file:bg-accent"
            />
            <p id={fileHintId} className="text-xs text-muted-foreground">
              PNG, JPEG or WebP, up to 2 MB.
            </p>
            {avatarError ? (
              <p id={avatarErrorId} role="alert" className="text-sm text-destructive">
                {avatarError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              variant="outline"
              disabled={!avatarFile || avatarBusy}
            >
              <Upload aria-hidden="true" />
              Upload avatar
            </Button>
            {user.avatarUrl ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:bg-transparent active:bg-destructive/10"
                disabled={avatarBusy}
                onClick={handleRemoveAvatar}
              >
                <Trash2 aria-hidden="true" />
                Remove avatar
              </Button>
            ) : null}
          </div>
          {avatarBusy || avatarStatus ? (
            <p role="status" className="text-sm text-muted-foreground">
              {uploadAvatar.isPending
                ? 'Uploading…'
                : removeAvatar.isPending
                  ? 'Removing…'
                  : avatarStatus}
            </p>
          ) : null}
        </form>
      </div>
    </section>
  )
}
