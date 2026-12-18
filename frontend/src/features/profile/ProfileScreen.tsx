import { ArrowLeft, Trash2, Upload } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Avatar from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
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
  if (
    error instanceof ApiError &&
    error.code === 'VALIDATION_FAILED' &&
    /^displayName\b/.test(error.message)
  ) {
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
  const focusFileAfterBusyRef = useRef(false)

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
  const busy = updateProfile.isPending || avatarBusy
  const avatarFileInvalid = avatarFile ? validateAvatarFile(avatarFile) !== null : false

  const nameId = `${id}-display-name`
  const nameHintId = `${id}-display-name-hint`
  const nameErrorId = `${id}-display-name-error`
  const fileId = `${id}-avatar-file`
  const fileHintId = `${id}-avatar-hint`
  const avatarErrorId = `${id}-avatar-error`

  const liveStatus = updateProfile.isPending
    ? 'Saving display name.'
    : uploadAvatar.isPending
      ? 'Uploading avatar.'
      : removeAvatar.isPending
        ? 'Removing avatar.'
        : (nameStatus ?? avatarStatus ?? '')

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!busy && focusFileAfterBusyRef.current) {
      focusFileAfterBusyRef.current = false
      fileInputRef.current?.focus()
    }
  }, [busy])

  function handleDisplayNameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) {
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
    if (busy) {
      return
    }
    setAvatarFile(file)
    setAvatarStatus(null)
    setNameStatus(null)
    if (!file) {
      setAvatarError(null)
      return
    }
    const validationError = validateAvatarFile(file)
    setAvatarError(validationError)
    if (validationError) {
      fileInputRef.current?.focus()
    }
  }

  function handleAvatarUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) {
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
      onSuccess: () => {
        setAvatarFile(null)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
        setAvatarStatus('Avatar updated.')
        focusFileAfterBusyRef.current = true
        fileInputRef.current?.focus()
      },
      onError: (error) => {
        setAvatarError(apiErrorMessage(error, 'Could not update the avatar.'))
        focusFileAfterBusyRef.current = true
        fileInputRef.current?.focus()
      },
    })
  }

  function handleRemoveAvatar() {
    setAvatarError(null)
    setAvatarStatus(null)
    setNameStatus(null)
    removeAvatar.mutate(undefined, {
      onSuccess: () => {
        setAvatarFile(null)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
        setAvatarStatus('Avatar removed.')
        focusFileAfterBusyRef.current = true
        fileInputRef.current?.focus()
      },
      onError: (error) => {
        setAvatarError(apiErrorMessage(error, 'Could not remove the avatar.'))
        focusFileAfterBusyRef.current = true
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

      <div className="mt-4 grid max-w-md grid-cols-1 gap-6 rounded-xl border border-border bg-card p-6 shadow-card">
        <p aria-live="polite" aria-atomic="true" className="sr-only">
          {liveStatus}
        </p>
        <div className="flex min-w-0 items-center gap-4" aria-busy={avatarBusy}>
          <Avatar
            user={user}
            size="lg"
            className={avatarBusy ? 'opacity-70' : undefined}
          />
          <div className="min-w-0">
            <p className="wrap-anywhere text-base font-medium text-foreground">
              {user.displayName}
            </p>
            <p className="wrap-anywhere text-sm text-muted-foreground">@{user.username}</p>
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
              readOnly={busy}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? nameErrorId : nameHintId}
            />
            {nameError ? (
              <p id={nameErrorId} role="alert" className="text-sm text-destructive">
                {nameError}
              </p>
            ) : (
              <p id={nameHintId} className="text-xs text-muted-foreground">
                1–60 characters.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              disabled={busy || displayName.trim() === user.displayName}
            >
              Save changes
            </Button>
            {updateProfile.isPending || nameStatus ? (
              <p role="status" aria-live="off" className="text-sm text-muted-foreground">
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
            <div className="flex min-w-0 items-center gap-2">
              <input
                ref={fileInputRef}
                id={fileId}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
                disabled={busy}
                aria-invalid={avatarError ? true : undefined}
                aria-describedby={
                  avatarError ? `${fileHintId} ${avatarErrorId}` : fileHintId
                }
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                onClick={() => {
                  if (!busy) {
                    fileInputRef.current?.click()
                  }
                }}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center justify-center rounded-md border bg-background px-3 text-sm font-medium text-foreground transition-colors duration-fast ease-standard peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring',
                  avatarError ? 'border-destructive' : 'border-border',
                  busy
                    ? 'pointer-events-none opacity-60'
                    : 'cursor-pointer hover:bg-muted',
                )}
              >
                Choose image
              </span>
              <span
                className="min-w-0 flex-1 truncate text-sm text-muted-foreground"
                title={avatarFile?.name}
              >
                {avatarFile?.name ?? 'No image chosen'}
              </span>
            </div>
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
              disabled={!avatarFile || avatarFileInvalid || busy}
            >
              <Upload aria-hidden="true" />
              Upload avatar
            </Button>
            {user.avatarUrl ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:bg-muted hover:text-destructive active:bg-destructive/10"
                disabled={busy}
                onClick={handleRemoveAvatar}
              >
                <Trash2 aria-hidden="true" />
                Remove avatar
              </Button>
            ) : null}
          </div>
          {avatarBusy || avatarStatus ? (
            <p role="status" aria-live="off" className="text-sm text-muted-foreground">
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
