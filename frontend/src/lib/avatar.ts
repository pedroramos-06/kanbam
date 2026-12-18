export const AVATAR_TONE_COUNT = 6

/** 1–2 uppercase initials from the first and last name parts, or the first two letters of one part. */
export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    return '?'
  }
  if (parts.length === 1) {
    return Array.from(parts[0]).slice(0, 2).join('').toUpperCase()
  }
  const first = Array.from(parts[0])[0]
  const last = Array.from(parts[parts.length - 1])[0]
  return `${first}${last}`.toUpperCase()
}

/** Stable palette index derived from the user id so an avatar keeps its tone. */
export function avatarToneIndex(userId: number): number {
  const id = Number.isFinite(userId) ? Math.trunc(userId) : 0
  const hash = Math.imul(id, 2654435761) >>> 0
  return hash % AVATAR_TONE_COUNT
}

const avatarRevisions = new Map<string, number>()
const seenAvatarUrls = new Set<string>()

/**
 * Bump the display revision for an uploaded avatar URL. The server URL is
 * stable (`/api/users/{id}/avatar`), so replacing the image needs a changed
 * query string to make the browser fetch the new bytes.
 */
export function bumpAvatarRevision(avatarUrl: string): void {
  avatarRevisions.set(avatarUrl, (avatarRevisions.get(avatarUrl) ?? 0) + 1)
}

/** Remember that a URL has already been rendered, so its next upload busts the cache. */
export function markAvatarSeen(avatarUrl: string): void {
  seenAvatarUrls.add(avatarUrl)
}

/** Bump only when the URL was already rendered; a first upload keeps the plain URL. */
export function bumpAvatarRevisionIfSeen(avatarUrl: string): void {
  if (seenAvatarUrls.has(avatarUrl)) {
    bumpAvatarRevision(avatarUrl)
  }
}

/** The image URL including its current cache-busting revision, when any. */
export function avatarImageSrc(avatarUrl: string): string {
  const revision = avatarRevisions.get(avatarUrl)
  if (!revision) {
    return avatarUrl
  }
  const separator = avatarUrl.includes('?') ? '&' : '?'
  return `${avatarUrl}${separator}v=${revision}`
}

/** Clear display revisions; used by tests so each case starts with a fresh session. */
export function resetAvatarRevisions(): void {
  avatarRevisions.clear()
  seenAvatarUrls.clear()
}
