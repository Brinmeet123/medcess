export const AVATAR_IDS = ['initials', 'pulse', 'book', 'compass', 'shield', 'star'] as const

export type AvatarId = (typeof AVATAR_IDS)[number]

export const AVATAR_CHOICES: { id: AvatarId; label: string }[] = [
  { id: 'initials', label: 'Initials' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'book', label: 'Study' },
  { id: 'compass', label: 'Journey' },
  { id: 'shield', label: 'Shield' },
  { id: 'star', label: 'Star' },
]

export type PublicMark =
  | { kind: 'hidden' }
  | { kind: 'initials'; text: string }
  | { kind: 'icon'; id: Exclude<AvatarId, 'initials'> }
  | { kind: 'photo'; url: string }

export function normalizeAvatarId(value: unknown): AvatarId {
  return typeof value === 'string' && (AVATAR_IDS as readonly string[]).includes(value) ? (value as AvatarId) : 'initials'
}

export function httpsUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.href
  } catch {
    return null
  }
}

export function initialsFromUsername(username: string): string {
  const letters = username.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase()
  return letters || 'M'
}

function initialsFromName(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  return letters || 'M'
}

/** What other people may see. Hidden unless the player opted in. Never uses the account name. */
export function publicMark(input: {
  showAvatar: boolean
  avatarId: string | null | undefined
  username: string
  image: string | null | undefined
}): PublicMark {
  if (!input.showAvatar) return { kind: 'hidden' }
  const id = normalizeAvatarId(input.avatarId)
  if (id !== 'initials') return { kind: 'icon', id }
  const photo = httpsUrl(input.image)
  if (photo) return { kind: 'photo', url: photo }
  return { kind: 'initials', text: initialsFromUsername(input.username) }
}

/** The signed-in dashboard. The account name is only used for that person's own initials. */
export function ownerMark(input: { avatarId: string | null | undefined; name: string; image: string | null | undefined }): PublicMark {
  const id = normalizeAvatarId(input.avatarId)
  if (id !== 'initials') return { kind: 'icon', id }
  const photo = httpsUrl(input.image)
  if (photo) return { kind: 'photo', url: photo }
  return { kind: 'initials', text: initialsFromName(input.name) }
}
