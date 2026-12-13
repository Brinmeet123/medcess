import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { practiceSnapshot } from '@/lib/xpLedger'

export const dynamic = 'force-dynamic'

/** Lightweight signed-in practice level for the header chip. */
export async function GET() {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }

  const progress = await practiceSnapshot(prisma, userId)
  return NextResponse.json({
    userId,
    level: progress.level,
    rank: progress.rank,
    lifetimeXp: progress.lifetimeXp,
    nextLevelAt: progress.nextLevelAt,
    xpToNext: progress.xpToNext,
    maxed: progress.maxed,
  })
}
