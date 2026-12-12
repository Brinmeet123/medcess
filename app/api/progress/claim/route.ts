import { NextResponse } from 'next/server'
import { readSignedInOrGuest } from '@/lib/dailyCase/actor'
import { claimGuestProgressIfPresent } from '@/lib/progressClaim'

export async function POST() {
  const { userId, guestId } = await readSignedInOrGuest()
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to save progress.' }, { status: 401 })
  }
  if (!guestId) {
    return NextResponse.json({ daily: [], cases: [] })
  }
  try {
    const result = await claimGuestProgressIfPresent(userId, guestId)
    return NextResponse.json(result ?? { daily: [], cases: [] })
  } catch (error) {
    console.error('progress claim:', error)
    return NextResponse.json({ error: 'Could not save guest progress.' }, { status: 500 })
  }
}
