import { randomUUID } from 'crypto'
import type { Prisma } from '@prisma/client'
import { DAILY_PUZZLES } from '@/data/dailyCases'
import { scenarios } from '@/data/scenarios'
import { utcDateKey } from '@/lib/calendar'
import { evaluateAchievements, type AchievementStatus } from '@/lib/achievements'
import { nextUtcMidnight, summarizeDailyCases, type DailyCaseStats } from '@/lib/dailyStats'
import type { AttemptFact, DailyFact, EngagementFacts, XpFact } from '@/lib/engagementFacts'
import { averagePercent, completionPercent, masteryStars, type MasteryStars } from '@/lib/mastery'
import { missionBoard, type MissionProgress } from '@/lib/missions'
import { prisma } from '@/lib/prisma'
import { activityCalendar, calendarStreak, streakMilestone, type ActivityDay } from '@/lib/streaks'
import { normalizeClinicalScore } from '@/lib/clinicalScale'
import { diagnosisCorrectFromRubric, perfectFromAttempt } from '@/lib/xpPlan'
import { practiceProgress, RANKS } from '@/lib/xp'
import { grantXp } from '@/lib/xpLedger'

type Db = Prisma.TransactionClient | typeof prisma

export type MissionView = MissionProgress & { justAwarded: boolean }

export type SpecialtyMastery = {
  name: string
  completed: number
  total: number
  correct: number
  averagePoints: number | null
  averagePercent: number | null
  completionPercent: number
  stars: MasteryStars
}

export type RankStep = {
  level: number
  title: string
  minXp: number
  state: 'done' | 'current' | 'ahead'
}

export type CaseResult = {
  scenarioId: string
  correct: boolean
  bestPoints: number
}

export type EngagementView = {
  lifetimeXp: number
  level: number
  rank: string
  cases: CaseResult[]
  calendar: ActivityDay[]
  milestone: number | null
  streakCurrent: number
  streakLongest: number
  achievements: AchievementStatus[]
  fresh: AchievementStatus[]
  unlockedCount: number
  missions: MissionView[]
  specialties: SpecialtyMastery[]
  ranks: RankStep[]
  daily: DailyCaseStats & { currentStreak: number; longestStreak: number; resetsAt: string }
}

function guessCount(value: unknown): number {
  return Array.isArray(value) ? value.length : 0
}

async function loadFacts(db: Db, userId: string): Promise<EngagementFacts> {
  const [attempts, dailies, awards] = await Promise.all([
    db.scenarioAttempt.findMany({
      where: { userId, status: 'completed' },
      select: { scenarioId: true, score: true, rubric: true, updatedAt: true },
    }),
    db.dailyCaseAttempt.findMany({
      where: { ownerKey: userId, status: { in: ['solved', 'failed', 'gave_up'] } },
      select: { puzzleDate: true, status: true, guesses: true },
    }),
    db.xpAward.findMany({
      where: { userId },
      select: { activityKey: true, amount: true, source: true, earnedAt: true },
    }),
  ])

  const attemptFacts: AttemptFact[] = []
  for (const attempt of attempts) {
    const scenario = scenarios.find((item) => item.id === attempt.scenarioId)
    if (!scenario) continue
    const normalized = normalizeClinicalScore(attempt.score, attempt.rubric)
    attemptFacts.push({
      scenarioId: attempt.scenarioId,
      specialty: scenario.specialty,
      difficulty: scenario.difficulty,
      at: attempt.updatedAt,
      points: normalized?.points ?? 0,
      correct: diagnosisCorrectFromRubric(attempt.rubric),
      perfect: perfectFromAttempt(attempt.score, attempt.rubric),
    })
  }

  const dailyFacts: DailyFact[] = dailies.flatMap((row) => {
    if (row.status !== 'solved' && row.status !== 'failed' && row.status !== 'gave_up') return []
    return [{ puzzleDate: row.puzzleDate, status: row.status, guessCount: guessCount(row.guesses) }]
  })

  const xp: XpFact[] = awards.map((award) => ({
    activityKey: award.activityKey,
    amount: award.amount,
    source: award.source,
    earnedAt: award.earnedAt,
  }))

  const totals = new Map<string, number>()
  for (const scenario of scenarios) totals.set(scenario.specialty, (totals.get(scenario.specialty) ?? 0) + 1)

  return {
    attempts: attemptFacts,
    dailies: dailyFacts,
    xp,
    specialties: [...totals.entries()].map(([name, total]) => ({ name, total })),
    practiceDates: attempts.map((attempt) => utcDateKey(attempt.updatedAt)),
  }
}

function specialtyMastery(facts: EngagementFacts): SpecialtyMastery[] {
  return facts.specialties
    .map((specialty) => {
      const seen = new Map<string, { points: number; correct: boolean }>()
      for (const attempt of facts.attempts) {
        if (attempt.specialty !== specialty.name) continue
        const previous = seen.get(attempt.scenarioId)
        if (!previous) {
          seen.set(attempt.scenarioId, { points: attempt.points, correct: attempt.correct })
          continue
        }
        if (attempt.points > previous.points) previous.points = attempt.points
        if (attempt.correct) previous.correct = true
      }
      const rows = [...seen.values()]
      const averagePoints = rows.length === 0 ? null : rows.reduce((sum, row) => sum + row.points, 0) / rows.length
      return {
        name: specialty.name,
        completed: rows.length,
        total: specialty.total,
        correct: rows.filter((row) => row.correct).length,
        averagePoints,
        averagePercent: averagePercent(averagePoints),
        completionPercent: completionPercent(rows.length, specialty.total),
        stars: masteryStars(rows.length, specialty.total, averagePoints),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

function toView(facts: EngagementFacts, achievements: AchievementStatus[], fresh: AchievementStatus[], missions: MissionView[], now: Date): EngagementView {
  const today = utcDateKey(now)
  const activityDates = [
    ...(facts.practiceDates ?? facts.attempts.map((attempt) => utcDateKey(attempt.at))),
    ...facts.dailies.map((row) => row.puzzleDate),
  ]
  const streak = calendarStreak(activityDates, today)
  const dailyStreak = calendarStreak(facts.dailies.map((row) => row.puzzleDate), today)
  const cases = new Map<string, CaseResult>()
  for (const attempt of facts.attempts) {
    const previous = cases.get(attempt.scenarioId)
    if (!previous) {
      cases.set(attempt.scenarioId, { scenarioId: attempt.scenarioId, correct: attempt.correct, bestPoints: attempt.points })
      continue
    }
    if (attempt.points > previous.bestPoints) previous.bestPoints = attempt.points
    if (attempt.correct) previous.correct = true
  }
  const lifetimeXp = facts.xp.reduce((sum, award) => sum + award.amount, 0)
  const progress = practiceProgress(lifetimeXp)
  const daily = summarizeDailyCases(facts.dailies)
  return {
    lifetimeXp,
    level: progress.level,
    rank: progress.rank,
    cases: [...cases.values()],
    calendar: activityCalendar(activityDates, today),
    milestone: streak.lastDate === today ? streakMilestone(streak.current) : null,
    streakCurrent: streak.current,
    streakLongest: streak.longest,
    achievements,
    fresh,
    unlockedCount: achievements.filter((achievement) => achievement.unlockedAt).length,
    missions,
    specialties: specialtyMastery(facts),
    ranks: RANKS.map((rank) => ({
      level: rank.level,
      title: rank.title,
      minXp: rank.minXp,
      state: rank.level < progress.level ? 'done' : rank.level === progress.level ? 'current' : 'ahead',
    })),
    daily: {
      ...daily,
      currentStreak: dailyStreak.current,
      longestStreak: dailyStreak.longest,
      resetsAt: nextUtcMidnight(now).toISOString(),
    },
  }
}

/** Awards finished missions, stores new achievements, and returns the current engagement view. */
async function disabledGamification(db: Db): Promise<{ achievements: string[]; missions: string[] }> {
  try {
    const row = await db.gamificationSetting.findUnique({ where: { id: 'default' } })
    return {
      achievements: row?.disabledAchievementIds ?? [],
      missions: row?.disabledMissionIds ?? [],
    }
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: string }).code) : ''
    if (code === 'P2021') return { achievements: [], missions: [] }
    throw error
  }
}

export async function syncEngagement(db: Db, userId: string, now: Date = new Date()): Promise<EngagementView> {
  const facts = await loadFacts(db, userId)
  const disabled = await disabledGamification(db)
  const board = missionBoard({
    userId,
    now,
    facts,
    puzzleDates: DAILY_PUZZLES.map((puzzle) => puzzle.date),
    hasHardCases: scenarios.some((scenario) => scenario.difficulty === 'Advanced'),
    disabledIds: disabled.missions,
  })
  const missions: MissionView[] = []
  for (const mission of board) {
    let justAwarded = false
    if (mission.complete) {
      const granted = await grantXp(db, userId, mission.activityKey, mission.xp, now, {
        source: 'mission',
        refId: mission.id,
      })
      justAwarded = granted.granted
      if (granted.granted) {
        facts.xp.push({
          activityKey: mission.activityKey,
          amount: mission.xp,
          source: 'mission',
          earnedAt: now,
        })
      }
    }
    missions.push({ ...mission, justAwarded })
  }

  const achievements = evaluateAchievements(facts, { disabledIds: disabled.achievements })
  const fresh: AchievementStatus[] = []
  for (const achievement of achievements) {
    if (!achievement.unlockedAt) continue
    const inserted = await db.$queryRaw<{ id: string }[]>`
      INSERT INTO "AchievementUnlock" ("id", "userId", "achievementId", "unlockedAt")
      VALUES (${randomUUID()}, ${userId}, ${achievement.id}, ${achievement.unlockedAt})
      ON CONFLICT ("userId", "achievementId") DO NOTHING
      RETURNING "id"
    `
    if (inserted.length > 0 && now.getTime() - achievement.unlockedAt.getTime() <= 15 * 60 * 1000) {
      fresh.push(achievement)
    }
  }

  const stored = await db.achievementUnlock.findMany({
    where: { userId },
    select: { achievementId: true, unlockedAt: true },
  })
  const saved = new Map(stored.map((row) => [row.achievementId, row.unlockedAt]))
  for (const achievement of achievements) {
    const unlockedAt = saved.get(achievement.id)
    if (!unlockedAt) continue
    achievement.unlockedAt = unlockedAt
    achievement.progress = Math.max(achievement.progress, achievement.target)
  }

  return toView(facts, achievements, fresh, missions, now)
}

export async function loadEngagement(userId: string, now: Date = new Date()): Promise<EngagementView> {
  return prisma.$transaction((tx) => syncEngagement(tx, userId, now))
}
