'use server'

import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { saveProfileSettings } from '@/lib/communityStore'

async function requireUser(callback: string): Promise<string> {
  const session = await auth()
  if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent(callback)}`)
  return session.user.id
}

function checked(form: FormData, name: string): boolean {
  return form.get(name) === 'on'
}

export async function saveProfile(form: FormData) {
  const userId = await requireUser('/profile')
  const result = await saveProfileSettings(userId, {
    publicName: String(form.get('publicName') ?? ''),
    visibility: String(form.get('visibility') ?? 'private'),
    leaderboardOptIn: checked(form, 'leaderboard'),
    showJoinedAt: checked(form, 'showJoined'),
    showAvatar: checked(form, 'showAvatar'),
    avatarId: String(form.get('avatar') ?? 'initials'),
    featured: form.getAll('featured').map(String),
  })
  redirect(result.error ? `/profile?error=${encodeURIComponent(result.error)}` : '/profile?saved=1')
}
