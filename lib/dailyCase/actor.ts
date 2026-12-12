import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import {
  attachGuestSessionCookie,
  createGuestSession,
  getGuestSessionIdFromCookies,
  guestActorId,
} from '@/lib/ai/guestSession'
import { claimGuestProgressIfPresent } from '@/lib/progressClaim'
import { loadDailyCaseView } from '@/lib/dailyCase/store'
import type { PublicDailyCase } from '@/lib/dailyCase/types'

export async function readSignedInOrGuest(): Promise<{ userId: string | null; guestId: string | null }> {
  const session = await auth()
  const guestId = await getGuestSessionIdFromCookies()
  return { userId: session?.user?.id ?? null, guestId }
}

export async function prepareDailyCaseView(focusDate?: string | null): Promise<PublicDailyCase> {
  const { userId, guestId } = await readSignedInOrGuest()
  if (userId && guestId) await claimGuestProgressIfPresent(userId, guestId)
  const ownerKey = userId ?? (guestId ? guestActorId(guestId) : null)
  return loadDailyCaseView({
    ownerKey,
    viewer: userId ? 'account' : 'guest',
    focusDate,
  })
}

export async function actorForDailyMutation(): Promise<{
  ownerKey: string
  viewer: PublicDailyCase['viewer']
  signedGuestCookie: string | null
}> {
  const { userId, guestId } = await readSignedInOrGuest()
  if (userId) {
    if (guestId) await claimGuestProgressIfPresent(userId, guestId)
    return { ownerKey: userId, viewer: 'account', signedGuestCookie: null }
  }
  if (guestId) {
    return { ownerKey: guestActorId(guestId), viewer: 'guest', signedGuestCookie: null }
  }
  const created = createGuestSession()
  return {
    ownerKey: guestActorId(created.guestId),
    viewer: 'guest',
    signedGuestCookie: created.signedValue,
  }
}

export function jsonWithGuestCookie(body: unknown, signedGuestCookie: string | null, status = 200): NextResponse {
  const response = NextResponse.json(body, { status })
  if (signedGuestCookie) attachGuestSessionCookie(response, signedGuestCookie)
  return response
}
