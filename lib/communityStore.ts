import { prisma } from '@/lib/prisma'
import { practiceProgress } from '@/lib/xp'
import { normalizeClinicalScore } from '@/lib/clinicalScale'
import { diagnosisCorrectFromRubric } from '@/lib/xpPlan'
import { publicMark, normalizeAvatarId, type PublicMark } from '@/lib/avatars'
import {
  FEATURED_LIMIT,
  LEADERBOARD_PAGE_SIZE,
  type LeaderboardBoard,
  type LeaderboardPeriod,
  canViewProfile,
  leaderboardPeriod,
  publicLabel,
  rankRows,
  validatePublicName,
} from '@/lib/community'

const publicUserSelect = {
  id: true,
  username: true,
  publicName: true,
  image: true,
  avatarId: true,
  showAvatar: true,
  leaderboardOptIn: true,
  profileVisibility: true,
  showJoinedAt: true,
  featuredAchievementIds: true,
  createdAt: true,
} as const

export type PublicCard = {
  username: string
  label: string
  level: number
  rank: string
  score: number
  rankPlace: number
  mark: PublicMark
  you: boolean
}

async function lifetimeByUser(ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map()
  const rows = await prisma.xpAward.groupBy({
    by: ['userId'],
    where: { userId: { in: ids } },
    _sum: { amount: true },
  })
  return new Map(rows.map((row) => [row.userId, row._sum.amount ?? 0]))
}

export async function loadLeaderboard(input: {
  board: LeaderboardBoard
  period: LeaderboardPeriod
  page: number
  viewerId: string | null
  now?: Date
}): Promise<{
  rows: PublicCard[]
  page: number
  pages: number
  viewer: { optedIn: boolean; rank: number | null; score: number; label: string } | null
}> {
  const now = input.now ?? new Date()
  const range = input.board === 'xp' ? leaderboardPeriod(input.period, now) : { start: null, end: null }
  const earnedAt = range.start && range.end ? { gte: range.start, lt: range.end } : undefined

  let scored: { userId: string; score: number; reachedAt: number }[] = []
  if (input.board === 'xp') {
    const grouped = await prisma.xpAward.groupBy({
      by: ['userId'],
      where: { earnedAt, user: { leaderboardOptIn: true } },
      _sum: { amount: true },
      _max: { earnedAt: true },
    })
    scored = grouped
      .filter((row) => (row._sum.amount ?? 0) > 0)
      .map((row) => ({
        userId: row.userId,
        score: row._sum.amount ?? 0,
        reachedAt: row._max.earnedAt?.getTime() ?? 0,
      }))
  } else if (input.board === 'cases') {
    const attempts = await prisma.scenarioAttempt.findMany({
      where: { status: 'completed', user: { leaderboardOptIn: true } },
      select: { userId: true, scenarioId: true, updatedAt: true },
    })
    const byUser = new Map<string, { ids: Set<string>; reachedAt: number }>()
    for (const attempt of attempts) {
      const current = byUser.get(attempt.userId) ?? { ids: new Set<string>(), reachedAt: 0 }
      const before = current.ids.size
      current.ids.add(attempt.scenarioId)
      if (current.ids.size > before) current.reachedAt = Math.max(current.reachedAt, attempt.updatedAt.getTime())
      byUser.set(attempt.userId, current)
    }
    scored = [...byUser.entries()].map(([userId, value]) => ({
      userId,
      score: value.ids.size,
      reachedAt: value.reachedAt,
    }))
  } else {
    const solves = await prisma.dailyCaseAttempt.findMany({
      where: { status: 'solved', NOT: { ownerKey: { startsWith: 'guest:' } } },
      select: { ownerKey: true, updatedAt: true },
    })
    const opted = new Set(
      (
        await prisma.user.findMany({
          where: { leaderboardOptIn: true, id: { in: [...new Set(solves.map((row) => row.ownerKey))] } },
          select: { id: true },
        })
      ).map((user) => user.id)
    )
    const byUser = new Map<string, { score: number; reachedAt: number }>()
    for (const solve of solves) {
      if (!opted.has(solve.ownerKey)) continue
      const current = byUser.get(solve.ownerKey) ?? { score: 0, reachedAt: 0 }
      current.score += 1
      current.reachedAt = Math.max(current.reachedAt, solve.updatedAt.getTime())
      byUser.set(solve.ownerKey, current)
    }
    scored = [...byUser.entries()].map(([userId, value]) => ({ userId, ...value }))
  }

  const users = await prisma.user.findMany({
    where: { id: { in: scored.map((row) => row.userId) } },
    select: publicUserSelect,
  })
  const byId = new Map(users.map((user) => [user.id, user]))
  const ranked = rankRows(
    scored.flatMap((row) => {
      const user = byId.get(row.userId)
      if (!user) return []
      return [{ ...row, username: user.username }]
    })
  )
  const pages = Math.max(1, Math.ceil(ranked.length / LEADERBOARD_PAGE_SIZE))
  const page = Math.min(input.page, pages)
  const slice = ranked.slice((page - 1) * LEADERBOARD_PAGE_SIZE, page * LEADERBOARD_PAGE_SIZE)
  const lifetime = await lifetimeByUser(slice.map((row) => row.userId))
  const rows: PublicCard[] = slice.map((row) => {
    const user = byId.get(row.userId)!
    const progress = practiceProgress(lifetime.get(row.userId) ?? 0)
    return {
      username: user.username,
      label: publicLabel(user),
      level: progress.level,
      rank: progress.rank,
      score: row.score,
      rankPlace: row.rank,
      mark: publicMark(user),
      you: user.id === input.viewerId,
    }
  })

  let viewer: { optedIn: boolean; rank: number | null; score: number; label: string } | null = null
  if (input.viewerId) {
    const self = await prisma.user.findUnique({ where: { id: input.viewerId }, select: publicUserSelect })
    if (self) {
      const place = ranked.find((row) => row.userId === self.id)
      viewer = {
        optedIn: self.leaderboardOptIn,
        rank: place?.rank ?? null,
        score: place?.score ?? 0,
        label: publicLabel(self),
      }
    }
  }

  return { rows, page, pages, viewer }
}

export async function saveProfileSettings(
  userId: string,
  input: {
    publicName: string
    visibility: string
    leaderboardOptIn: boolean
    showJoinedAt: boolean
    showAvatar: boolean
    avatarId: string
    featured: string[]
  }
): Promise<{ error?: string }> {
  const visibility = input.visibility === 'public' ? 'public' : 'private'
  const publicName = input.publicName.trim() ? validatePublicName(input.publicName) : null
  if (input.publicName.trim() && !publicName) {
    return { error: 'Use a public name with letters and numbers only. It is not your account name.' }
  }
  const unlocked = new Set(
    (await prisma.achievementUnlock.findMany({ where: { userId }, select: { achievementId: true } })).map(
      (row) => row.achievementId
    )
  )
  const featured = input.featured.filter((id) => unlocked.has(id)).slice(0, FEATURED_LIMIT)
  await prisma.user.update({
    where: { id: userId },
    data: {
      publicName,
      profileVisibility: visibility,
      leaderboardOptIn: input.leaderboardOptIn,
      showJoinedAt: input.showJoinedAt,
      showAvatar: input.showAvatar,
      avatarId: normalizeAvatarId(input.avatarId),
      featuredAchievementIds: featured,
    },
  })
  return {}
}

export async function profileForViewer(username: string, viewerId: string | null) {
  const owner = await prisma.user.findUnique({
    where: { username: username.toLowerCase() },
    select: publicUserSelect,
  })
  if (!owner) return { missing: true as const }
  const allowed = canViewProfile({
    visibility: owner.profileVisibility,
    viewerId,
    ownerId: owner.id,
  })
  if (!allowed) return { missing: false as const, allowed: false as const, username: owner.username }
  const lifetime = (await lifetimeByUser([owner.id])).get(owner.id) ?? 0
  const progress = practiceProgress(lifetime)
  const [caseRows, solves] = await Promise.all([
    prisma.scenarioAttempt.findMany({
      where: { userId: owner.id, status: 'completed' },
      select: { scenarioId: true, score: true, rubric: true },
    }),
    prisma.dailyCaseAttempt.count({ where: { ownerKey: owner.id, status: 'solved' } }),
  ])
  const best = new Map<string, { points: number; correct: boolean }>()
  for (const row of caseRows) {
    const normalized = normalizeClinicalScore(row.score, row.rubric)
    const points = normalized?.points ?? 0
    const current = best.get(row.scenarioId)
    if (!current || points > current.points) {
      best.set(row.scenarioId, { points, correct: diagnosisCorrectFromRubric(row.rubric) })
    }
  }
  const completed = best.size
  const correct = [...best.values()].filter((row) => row.correct).length
  const average = completed === 0 ? null : Math.round([...best.values()].reduce((sum, row) => sum + row.points, 0) / completed)
  return {
    missing: false as const,
    allowed: true as const,
    self: viewerId === owner.id,
    username: owner.username,
    label: publicLabel(owner),
    level: progress.level,
    rank: progress.rank,
    lifetimeXp: lifetime,
    completed,
    accuracy: completed === 0 ? null : Math.round((correct / completed) * 100),
    average,
    dailySolved: solves,
    mark: publicMark(owner),
    joinedAt: owner.showJoinedAt ? owner.createdAt : null,
    featured: owner.featuredAchievementIds,
    visibility: owner.profileVisibility,
  }
}
