import { randomBytes, randomUUID } from 'crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { scenarios } from '@/data/scenarios'
import { practiceProgress } from '@/lib/xp'
import { normalizeClinicalScore } from '@/lib/clinicalScale'
import { diagnosisCorrectFromRubric } from '@/lib/xpPlan'
import {
  CHALLENGE_DAYS,
  FEATURED_LIMIT,
  LEADERBOARD_PAGE_SIZE,
  type LeaderboardBoard,
  type LeaderboardPeriod,
  canViewProfile,
  leaderboardPeriod,
  makeCode,
  pairIds,
  publicLabel,
  rankRows,
  validatePublicName,
  visibleChallengeStatus,
} from '@/lib/community'

type Db = Prisma.TransactionClient | PrismaClient

const publicUserSelect = {
  id: true,
  username: true,
  publicName: true,
  image: true,
  showAvatar: true,
  leaderboardOptIn: true,
  profileVisibility: true,
  showJoinedAt: true,
  friendRequests: true,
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
  avatarUrl: string | null
  you: boolean
}

function safeAvatar(show: boolean, image: string | null): string | null {
  if (!show || !image) return null
  try {
    const url = new URL(image)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.href
  } catch {
    return null
  }
}

function newCode(length = 8): string {
  return makeCode(randomBytes(length), length)
}

export async function recordChallengeProgress(
  db: Db,
  input: { userId: string; scenarioId: string; points: number; correct: boolean; now: Date }
): Promise<void> {
  const rows = await db.friendChallenge.findMany({
    where: {
      scenarioId: input.scenarioId,
      status: { in: ['pending', 'active'] },
      expiresAt: { gt: input.now },
      OR: [{ challengerId: input.userId }, { opponentId: input.userId }],
    },
  })
  for (const row of rows) {
    const mine = row.challengerId === input.userId
    const previous = mine ? row.challengerPoints : row.opponentPoints
    const nextPoints = previous == null ? input.points : Math.max(previous, input.points)
    const challengerPoints = mine ? nextPoints : row.challengerPoints
    const opponentPoints = mine ? row.opponentPoints : nextPoints
    const challengerCorrect = mine ? Boolean(row.challengerCorrect || input.correct) : row.challengerCorrect
    const opponentCorrect = mine ? row.opponentCorrect : Boolean(row.opponentCorrect || input.correct)
    const both = challengerPoints != null && opponentPoints != null && Boolean(row.opponentId)
    await db.friendChallenge.update({
      where: { id: row.id },
      data: {
        challengerPoints,
        opponentPoints,
        challengerCorrect,
        opponentCorrect,
        status: both ? 'completed' : row.status,
        completedAt: both ? input.now : row.completedAt,
      },
    })
  }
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
      avatarUrl: safeAvatar(user.showAvatar, user.image),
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
    friendRequests: string
    featured: string[]
  }
): Promise<{ error?: string }> {
  const visibility = input.visibility === 'public' || input.visibility === 'friends' ? input.visibility : 'private'
  const friendRequests = input.friendRequests === 'off' ? 'off' : 'open'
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
      friendRequests,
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
  const friends = viewerId ? await areFriends(viewerId, owner.id) : false
  const allowed = canViewProfile({
    visibility: owner.profileVisibility,
    viewerId,
    ownerId: owner.id,
    friends,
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
    avatarUrl: safeAvatar(owner.showAvatar, owner.image),
    joinedAt: owner.showJoinedAt ? owner.createdAt : null,
    featured: owner.featuredAchievementIds,
    visibility: owner.profileVisibility,
  }
}

async function areFriends(a: string, b: string): Promise<boolean> {
  if (a === b) return false
  const pair = pairIds(a, b)
  const row = await prisma.friendship.findUnique({ where: { userLowId_userHighId: pair } })
  return row?.status === 'accepted'
}

export async function searchUsername(viewerId: string, raw: string) {
  const username = raw.trim().toLowerCase()
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return { error: 'Enter a username.' as const }
  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true, username: true, publicName: true, friendRequests: true },
  })
  if (!user || user.id === viewerId) return { error: user ? ('self' as const) : ('missing' as const) }
  const pair = pairIds(viewerId, user.id)
  const row = await prisma.friendship.findUnique({ where: { userLowId_userHighId: pair } })
  if (row?.status === 'blocked') return { error: 'missing' as const }
  return {
    username: user.username,
    label: publicLabel(user),
    requests: user.friendRequests,
    status: row?.status ?? 'none',
    incoming: row?.status === 'pending' && row.addresseeId === viewerId,
  }
}

export async function sendFriendRequest(viewerId: string, username: string): Promise<{ error?: string }> {
  const found = await searchUsername(viewerId, username)
  if ('error' in found) {
    if (found.error === 'self') return { error: 'That is your username.' }
    if (found.error === 'missing') return { error: 'No player with that username.' }
    return { error: 'Enter a username.' }
  }
  if (found.status === 'accepted') return { error: 'You are already friends.' }
  if (found.status === 'pending') return { error: found.incoming ? 'They already asked you.' : 'Request already sent.' }
  if (found.requests === 'off') return { error: 'This person is not accepting friend requests.' }
  const other = await prisma.user.findUnique({ where: { username: found.username }, select: { id: true } })
  if (!other) return { error: 'No player with that username.' }
  const pair = pairIds(viewerId, other.id)
  await prisma.friendship.create({
    data: {
      id: randomUUID(),
      ...pair,
      requesterId: viewerId,
      addresseeId: other.id,
      status: 'pending',
    },
  })
  return {}
}

export async function respondToFriend(viewerId: string, username: string, action: 'accept' | 'decline' | 'remove' | 'block') {
  const other = await prisma.user.findUnique({ where: { username: username.toLowerCase() }, select: { id: true } })
  if (!other || other.id === viewerId) return { error: 'That friend request is no longer available.' }
  const pair = pairIds(viewerId, other.id)
  const row = await prisma.friendship.findUnique({ where: { userLowId_userHighId: pair } })
  if (!row) return { error: 'That friend request is no longer available.' }
  if (action === 'block') {
    await prisma.friendship.update({
      where: { id: row.id },
      data: { status: 'blocked', blockedById: viewerId },
    })
    return {}
  }
  if (row.status === 'blocked') return { error: 'That friend request is no longer available.' }
  if (action === 'remove' || action === 'decline') {
    await prisma.friendship.delete({ where: { id: row.id } })
    return {}
  }
  if (row.status !== 'pending' || row.addresseeId !== viewerId) return { error: 'That friend request is no longer available.' }
  await prisma.friendship.update({ where: { id: row.id }, data: { status: 'accepted' } })
  return {}
}

export async function friendLists(viewerId: string) {
  const rows = await prisma.friendship.findMany({
    where: { OR: [{ userLowId: viewerId }, { userHighId: viewerId }] },
    include: {
      userLow: { select: { id: true, username: true, publicName: true } },
      userHigh: { select: { id: true, username: true, publicName: true } },
    },
    orderBy: { updatedAt: 'desc' },
  })
  const mapRow = (row: (typeof rows)[number]) => {
    const other = row.userLow.id === viewerId ? row.userHigh : row.userLow
    return { username: other.username, label: publicLabel(other), status: row.status, incoming: row.addresseeId === viewerId }
  }
  const visible = rows.filter((row) => row.status !== 'blocked' || row.blockedById === viewerId)
  return {
    friends: visible.filter((row) => row.status === 'accepted').map(mapRow),
    incoming: visible.filter((row) => row.status === 'pending' && row.addresseeId === viewerId).map(mapRow),
    outgoing: visible.filter((row) => row.status === 'pending' && row.requesterId === viewerId).map(mapRow),
    blocked: visible.filter((row) => row.status === 'blocked' && row.blockedById === viewerId).map(mapRow),
  }
}

export async function createChallenge(viewerId: string, friendUsername: string, scenarioId: string, now = new Date()) {
  const scenario = scenarios.find((item) => item.id === scenarioId)
  if (!scenario) return { error: 'Choose a case.' }
  const friend = await prisma.user.findUnique({ where: { username: friendUsername.toLowerCase() }, select: { id: true } })
  if (!friend || !(await areFriends(viewerId, friend.id))) return { error: 'Challenge a friend from your list.' }
  const existing = await prisma.friendChallenge.findFirst({
    where: {
      scenarioId,
      status: { in: ['pending', 'active'] },
      expiresAt: { gt: now },
      OR: [
        { challengerId: viewerId, opponentId: friend.id },
        { challengerId: friend.id, opponentId: viewerId },
      ],
    },
  })
  if (existing) return { code: existing.code }
  const expiresAt = new Date(now.getTime() + CHALLENGE_DAYS * 24 * 60 * 60 * 1000)
  const created = await prisma.friendChallenge.create({
    data: {
      id: randomUUID(),
      code: newCode(10),
      challengerId: viewerId,
      opponentId: friend.id,
      scenarioId,
      status: 'pending',
      expiresAt,
    },
  })
  return { code: created.code }
}

export async function acceptChallenge(viewerId: string, code: string, now = new Date()) {
  const row = await prisma.friendChallenge.findUnique({ where: { code } })
  if (!row) return { error: 'This challenge is not available.' }
  if (row.challengerId === viewerId) return { code: row.code }
  if (visibleChallengeStatus(row.status, row.expiresAt, now) === 'expired') return { error: 'This challenge has expired.' }
  if (row.status === 'declined' || row.status === 'completed') return { error: 'This challenge is not available.' }
  if (row.opponentId && row.opponentId !== viewerId) return { error: 'This challenge is not available.' }
  if (row.opponentId && !(await areFriends(viewerId, row.challengerId)) && row.opponentId !== viewerId) {
    return { error: 'This challenge is not available.' }
  }
  const both = row.challengerPoints != null && row.opponentPoints != null
  await prisma.friendChallenge.update({
    where: { id: row.id },
    data: {
      opponentId: viewerId,
      status: both ? 'completed' : 'active',
      completedAt: both ? now : null,
    },
  })
  return { code: row.code }
}

export async function declineChallenge(viewerId: string, code: string) {
  const row = await prisma.friendChallenge.findUnique({ where: { code } })
  if (!row || row.opponentId !== viewerId || row.status === 'completed') return { error: 'This challenge is not available.' }
  await prisma.friendChallenge.update({ where: { id: row.id }, data: { status: 'declined' } })
  return {}
}

export async function challengeView(code: string, viewerId: string | null, now = new Date()) {
  const row = await prisma.friendChallenge.findUnique({
    where: { code },
    include: {
      challenger: { select: { id: true, username: true, publicName: true } },
      opponent: { select: { id: true, username: true, publicName: true } },
    },
  })
  if (!row) return null
  const scenario = scenarios.find((item) => item.id === row.scenarioId)
  const status = visibleChallengeStatus(row.status, row.expiresAt, now)
  const revealed = status === 'completed'
  const involved = viewerId === row.challengerId || viewerId === row.opponentId
  return {
    code: row.code,
    status,
    involved,
    scenarioId: row.scenarioId,
    title: scenario?.title ?? 'Clinical case',
    chiefComplaint: scenario?.patientPersona.chiefComplaint ?? '',
    specialty: scenario?.specialty ?? '',
    difficulty: scenario?.difficulty ?? '',
    challenger: publicLabel(row.challenger),
    opponent: row.opponent ? publicLabel(row.opponent) : null,
    youAreChallenger: viewerId === row.challengerId,
    canAccept: Boolean(viewerId && viewerId !== row.challengerId && (row.opponentId == null || row.opponentId === viewerId) && (status === 'pending' || status === 'active')),
    canDecline: viewerId === row.opponentId && status === 'pending',
    scores: revealed
      ? {
          challengerPoints: row.challengerPoints,
          opponentPoints: row.opponentPoints,
          challengerCorrect: row.challengerCorrect,
          opponentCorrect: row.opponentCorrect,
        }
      : null,
    youFinished: involved && (viewerId === row.challengerId ? row.challengerPoints != null : row.opponentPoints != null),
  }
}

export async function challengeHistory(viewerId: string, now = new Date()) {
  const rows = await prisma.friendChallenge.findMany({
    where: { OR: [{ challengerId: viewerId }, { opponentId: viewerId }] },
    include: {
      challenger: { select: { username: true, publicName: true } },
      opponent: { select: { username: true, publicName: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
  return rows.map((row) => {
    const scenario = scenarios.find((item) => item.id === row.scenarioId)
    const status = visibleChallengeStatus(row.status, row.expiresAt, now)
    return {
      code: row.code,
      title: scenario?.title ?? 'Clinical case',
      status,
      withLabel: publicLabel(row.challengerId === viewerId && row.opponent ? row.opponent : row.challenger),
      revealed: status === 'completed',
      yourPoints: row.challengerId === viewerId ? row.challengerPoints : row.opponentPoints,
      theirPoints: row.challengerId === viewerId ? row.opponentPoints : row.challengerPoints,
    }
  })
}
