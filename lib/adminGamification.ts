import { scenarios } from '@/data/scenarios'
import { spoilerFindings, type SpoilerFinding } from '@/lib/caseCatalog'
import { utcDateKey } from '@/lib/calendar'
import { prisma } from '@/lib/prisma'
import { practiceProgress, RANKS, XP_CONFIG } from '@/lib/xp'

export function validateAdminXpAdjustment(amount: number, reason: string): string | null {
  if (!Number.isInteger(amount) || amount === 0 || amount < -1000 || amount > 1000) {
    return 'Enter a whole number from -1000 to 1000, other than zero.'
  }
  if (reason.trim().length < 8) return 'Enter a reason of at least 8 characters.'
  return null
}

export function validateAdminReason(reason: string): string | null {
  if (reason.trim().length < 8) return 'Enter a reason of at least 8 characters.'
  return null
}

function utcStart(daysAgo: number, now = new Date()): Date {
  const key = utcDateKey(now)
  const [year, month, day] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - daysAgo))
}

async function activeCount(since: Date): Promise<number> {
  const [xp, cases, daily] = await Promise.all([
    prisma.xpAward.findMany({ where: { earnedAt: { gte: since } }, select: { userId: true }, distinct: ['userId'] }),
    prisma.scenarioAttempt.findMany({
      where: { status: 'completed', updatedAt: { gte: since } },
      select: { userId: true },
      distinct: ['userId'],
    }),
    prisma.dailyCaseAttempt.findMany({
      where: { updatedAt: { gte: since }, NOT: { ownerKey: { startsWith: 'guest:' } } },
      select: { ownerKey: true },
      distinct: ['ownerKey'],
    }),
  ])
  const ids = new Set<string>([
    ...xp.map((row) => row.userId),
    ...cases.map((row) => row.userId),
    ...daily.map((row) => row.ownerKey),
  ])
  return ids.size
}

export type AdminOverview = {
  users: number
  activeDay: number
  activeWeek: number
  activeMonth: number
  completions: number
  averageScore: number | null
  dailyParticipation: number
  dailySolved: number
  retentionPercent: number | null
  specialties: { name: string; completions: number }[]
  levels: { level: number; title: string; count: number }[]
  missionAwards: number
  achievements: { id: string; count: number }[]
  suspicious: { username: string; awards: number; xp: number }[]
  audits: { action: string; reason: string; at: string; admin: string }[]
  reviews: SpoilerFinding[]
  disabledAchievementIds: string[]
  disabledMissionIds: string[]
}

export async function loadAdminOverview(): Promise<AdminOverview> {
  const now = new Date()
  const day = utcStart(0, now)
  const week = utcStart(6, now)
  const month = utcStart(29, now)
  const sinceSuspicious = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  const [
    users,
    activeDay,
    activeWeek,
    activeMonth,
    completions,
    score,
    dailyParticipation,
    dailySolved,
    awards,
    byCase,
    xpByUser,
    missionAwards,
    achievementGroups,
    recentAwards,
    audits,
    settings,
  ] = await Promise.all([
    prisma.user.count(),
    activeCount(day),
    activeCount(week),
    activeCount(month),
    prisma.scenarioAttempt.count({ where: { status: 'completed' } }),
    prisma.scenarioAttempt.aggregate({ where: { status: 'completed', score: { not: null } }, _avg: { score: true } }),
    prisma.dailyCaseAttempt.count(),
    prisma.dailyCaseAttempt.count({ where: { status: 'solved' } }),
    prisma.xpAward.findMany({ select: { userId: true, earnedAt: true } }),
    prisma.scenarioAttempt.groupBy({ by: ['scenarioId'], where: { status: 'completed' }, _count: { _all: true } }),
    prisma.xpAward.groupBy({ by: ['userId'], _sum: { amount: true } }),
    prisma.xpAward.count({ where: { activityKey: { startsWith: 'mission:' } } }),
    prisma.achievementUnlock.groupBy({ by: ['achievementId'], _count: { _all: true } }),
    prisma.xpAward.findMany({
      where: { awardedAt: { gte: sinceSuspicious } },
      select: { userId: true, amount: true },
    }),
    prisma.adminAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 12,
      include: { admin: { select: { username: true } } },
    }),
    prisma.gamificationSetting.findUnique({ where: { id: 'default' } }),
  ])

  const daysByUser = new Map<string, Set<string>>()
  for (const award of awards) {
    const days = daysByUser.get(award.userId) ?? new Set<string>()
    days.add(utcDateKey(award.earnedAt))
    daysByUser.set(award.userId, days)
  }
  const retained = [...daysByUser.values()].filter((days) => days.size >= 2).length
  const retentionPercent = daysByUser.size === 0 ? null : Math.round((retained / daysByUser.size) * 100)

  const specialtyCounts = new Map<string, number>()
  for (const row of byCase) {
    const specialty = scenarios.find((scenario) => scenario.id === row.scenarioId)?.specialty ?? 'Other'
    specialtyCounts.set(specialty, (specialtyCounts.get(specialty) ?? 0) + row._count._all)
  }
  const specialties = [...specialtyCounts.entries()]
    .map(([name, count]) => ({ name, completions: count }))
    .sort((a, b) => b.completions - a.completions || a.name.localeCompare(b.name))
    .slice(0, 8)

  const levelCounts = new Map<number, number>(RANKS.map((rank) => [rank.level, 0]))
  const awardedUsers = new Set<string>()
  for (const row of xpByUser) {
    awardedUsers.add(row.userId)
    const level = practiceProgress(row._sum.amount ?? 0).level
    levelCounts.set(level, (levelCounts.get(level) ?? 0) + 1)
  }
  levelCounts.set(1, (levelCounts.get(1) ?? 0) + Math.max(0, users - awardedUsers.size))
  const levels = RANKS.map((rank) => ({ level: rank.level, title: rank.title, count: levelCounts.get(rank.level) ?? 0 }))

  const burst = new Map<string, { awards: number; xp: number }>()
  for (const award of recentAwards) {
    const current = burst.get(award.userId) ?? { awards: 0, xp: 0 }
    current.awards += 1
    current.xp += award.amount
    burst.set(award.userId, current)
  }
  const suspiciousIds = [...burst.entries()].filter(([, row]) => row.awards >= 12 || row.xp >= 400)
  const names = suspiciousIds.length
    ? await prisma.user.findMany({
        where: { id: { in: suspiciousIds.map(([id]) => id) } },
        select: { id: true, username: true },
      })
    : []
  const nameById = new Map(names.map((user) => [user.id, user.username]))
  const suspicious = suspiciousIds
    .map(([id, row]) => ({ username: nameById.get(id) ?? 'unknown', awards: row.awards, xp: row.xp }))
    .sort((a, b) => b.xp - a.xp)

  return {
    users,
    activeDay,
    activeWeek,
    activeMonth,
    completions,
    averageScore: score._avg.score == null ? null : Math.round(score._avg.score),
    dailyParticipation,
    dailySolved,
    retentionPercent,
    specialties,
    levels,
    missionAwards,
    achievements: achievementGroups
      .map((row) => ({ id: row.achievementId, count: row._count._all }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
    suspicious,
    audits: audits.map((row) => ({
      action: row.action,
      reason: row.reason,
      at: row.createdAt.toISOString(),
      admin: row.admin.username,
    })),
    reviews: scenarios.flatMap((scenario) => spoilerFindings(scenario)),
    disabledAchievementIds: settings?.disabledAchievementIds ?? [],
    disabledMissionIds: settings?.disabledMissionIds ?? [],
  }
}

export { RANKS, XP_CONFIG }
