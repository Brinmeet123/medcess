'use server'

import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import {
  acceptChallenge,
  createChallenge,
  declineChallenge,
  respondToFriend,
  saveProfileSettings,
  sendFriendRequest,
} from '@/lib/communityStore'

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
    friendRequests: String(form.get('friendRequests') ?? 'open'),
    featured: form.getAll('featured').map(String),
  })
  redirect(result.error ? `/profile?error=${encodeURIComponent(result.error)}` : '/profile?saved=1')
}

export async function requestFriend(form: FormData) {
  const userId = await requireUser('/friends')
  const result = await sendFriendRequest(userId, String(form.get('username') ?? ''))
  redirect(result.error ? `/friends?error=${encodeURIComponent(result.error)}` : '/friends?sent=1')
}

export async function updateFriend(form: FormData) {
  const userId = await requireUser('/friends')
  const action = String(form.get('action') ?? '')
  if (action !== 'accept' && action !== 'decline' && action !== 'remove' && action !== 'block') {
    redirect('/friends?error=That%20action%20is%20not%20available.')
  }
  const result = await respondToFriend(userId, String(form.get('username') ?? ''), action)
  redirect(result.error ? `/friends?error=${encodeURIComponent(result.error)}` : '/friends?updated=1')
}

export async function startChallenge(form: FormData) {
  const userId = await requireUser('/friends')
  const result = await createChallenge(userId, String(form.get('friend') ?? ''), String(form.get('scenarioId') ?? ''))
  if (result.error || !result.code) redirect(`/friends?error=${encodeURIComponent(result.error ?? 'Choose a case.')}`)
  redirect(`/challenges/${result.code}`)
}

export async function acceptChallengeAction(form: FormData) {
  const code = String(form.get('code') ?? '')
  const userId = await requireUser(`/challenges/${code}`)
  const result = await acceptChallenge(userId, code)
  redirect(result.error ? `/challenges/${code}?error=${encodeURIComponent(result.error)}` : `/challenges/${result.code}`)
}

export async function declineChallengeAction(form: FormData) {
  const code = String(form.get('code') ?? '')
  const userId = await requireUser(`/challenges/${code}`)
  const result = await declineChallenge(userId, code)
  redirect(result.error ? `/challenges/${code}?error=${encodeURIComponent(result.error)}` : '/friends?updated=1')
}
