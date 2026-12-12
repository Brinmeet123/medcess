import { randomUUID } from 'crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { utcWeekRange } from '@/lib/calendar'
import {
  countWeeklyActivities,
  practiceProgress,
  XP_CONFIG,
  type PracticeProgress,
} from '@/lib/xp'

type Db = Prisma.TransactionClient

export function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === 'P2002'
}

export async function grantXp(
  tx: Db,
  userId: string,
  activityKey: string,
  amount: number,
  earnedAt: Date
): Promise<{ granted: boolean; amount: number }> {
  if (amount <= 0) return { granted: false, amount: 0 }
  // ON CONFLICT does not abort the surrounding Postgres transaction the way a caught unique error does.
  const inserted = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "XpAward" ("id", "userId", "activityKey", "amount", "awardedAt", "earnedAt")
    VALUES (${randomUUID()}, ${userId}, ${activityKey}, ${amount}, NOW(), ${earnedAt})
    ON CONFLICT ("userId", "activityKey") DO NOTHING
    RETURNING "id"
  `
  return inserted.length > 0 ? { granted: true, amount } : { granted: false, amount: 0 }
}

export async function lifetimeXp(tx: Db | typeof prisma, userId: string): Promise<number> {
  const total = await tx.xpAward.aggregate({
    where: { userId },
    _sum: { amount: true },
  })
  return total._sum.amount ?? 0
}

export async function practiceSnapshot(
  tx: Db | typeof prisma,
  userId: string
): Promise<PracticeProgress> {
  return practiceProgress(await lifetimeXp(tx, userId))
}

export type WeeklyPractice = PracticeProgress & {
  weeklyCount: number
  weeklyGoal: number
  weekStart: string
  weekEnd: string
}

export async function getPracticeSnapshot(userId: string, now: Date = new Date()): Promise<WeeklyPractice> {
  const awards = await prisma.xpAward.findMany({
    where: { userId },
    select: { amount: true, activityKey: true, earnedAt: true },
  })
  const lifetime = awards.reduce((sum, award) => sum + award.amount, 0)
  const progress = practiceProgress(lifetime)
  const week = utcWeekRange(now)
  return {
    ...progress,
    weeklyCount: countWeeklyActivities(awards, week),
    weeklyGoal: XP_CONFIG.weeklyGoal,
    weekStart: week.start.toISOString().slice(0, 10),
    weekEnd: new Date(week.end.getTime() - 1).toISOString().slice(0, 10),
  }
}
