import { randomUUID } from 'crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { scenarios, type Scenario } from '@/data/scenarios'
import { evaluatePerformance, scoreToLevel } from '@/lib/scoring'
import { normalizeClinicalScore, type ClinicalRubricStored, type StoredRubric } from '@/lib/clinicalScale'
import { sumBestScoresPerScenarioFromAttempts } from '@/lib/scenarioMastery'
import { isGuestAccessible } from '@/lib/caseAccess'
import { utcDateKey } from '@/lib/calendar'
import { percentFromPoints, performanceStars } from '@/lib/performanceStars'
import { pickLearningCases, type LearningCase } from '@/lib/recommendCase'
import { calendarStreak } from '@/lib/streaks'
import { practiceProgress, XP_CONFIG } from '@/lib/xp'
import { lifetimeXp, practiceSnapshot } from '@/lib/xpLedger'
import { GUIDED_REASONING_NOTE, diagnosisCorrectFromRubric, perfectFromAttempt, previewCaseXp } from '@/lib/xpPlan'
import { awardNewCaseXp, ensureXpRules } from '@/lib/xpSync'
import type { CaseRewardView } from '@/lib/caseReward'

type Db = Prisma.TransactionClient

export type CompletedCaseResult = {
  score: number
  feedback: string
  rubric: StoredRubric
  level: string
  totalScore: number
  streak: number
  scenarioBest: number
  alreadyCompleted: boolean
  xp: CaseRewardView
}

function learningCases(): LearningCase[] {
  return scenarios.map((scenario) => ({
    id: scenario.id,
    title: scenario.title,
    specialty: scenario.specialty,
    difficulty: scenario.difficulty,
    estimatedMinutes: scenario.estimatedMinutes,
    chiefComplaint: scenario.patientPersona.chiefComplaint,
    age: scenario.patientPersona.age,
  }))
}

function nextGuestCase(currentId: string): { id: string; title: string } | null {
  const open = scenarios.filter((scenario) => isGuestAccessible(scenario.id) && scenario.id !== currentId)
  const next = open[0]
  return next ? { id: next.id, title: next.title } : null
}

function starsFor(points: number | null, outOf: 200 | null): { stars: 0 | 1 | 2 | 3 | null; scorePercent: number | null } {
  const scorePercent = points == null ? null : percentFromPoints(points, outOf)
  return {
    scorePercent,
    stars: scorePercent == null ? null : performanceStars(scorePercent),
  }
}

async function learningContext(
  tx: Db,
  userId: string,
  scenario: Scenario,
  options: { omitCaseDay: string | null }
): Promise<Pick<CaseRewardView, 'streak' | 'specialty' | 'nextCase'>> {
  const [attempts, dailies, progress] = await Promise.all([
    tx.scenarioAttempt.findMany({
      where: { userId, status: 'completed' },
      select: { scenarioId: true, score: true, rubric: true, updatedAt: true },
    }),
    tx.dailyCaseAttempt.findMany({
      where: { ownerKey: userId, status: { in: ['solved', 'failed', 'gave_up'] } },
      select: { puzzleDate: true },
    }),
    tx.scenarioProgress.findMany({
      where: { userId, status: 'in_progress' },
      select: { scenarioId: true, updatedAt: true },
    }),
  ])
  const today = utcDateKey()
  const caseDays = attempts.map((attempt) => utcDateKey(attempt.updatedAt))
  const dailyDays = dailies.map((row) => row.puzzleDate)
  const after = calendarStreak([...caseDays, ...dailyDays], today)
  let increased = false
  if (options.omitCaseDay) {
    const without = [...caseDays]
    const index = without.indexOf(options.omitCaseDay)
    if (index >= 0) without.splice(index, 1)
    const before = calendarStreak([...without, ...dailyDays], today)
    increased = after.current > before.current
  }
  const completedIds = new Set(attempts.map((attempt) => attempt.scenarioId))
  const bestPoints = new Map<string, number>()
  for (const attempt of attempts) {
    const normalized = normalizeClinicalScore(attempt.score, attempt.rubric)
    const points = normalized?.points ?? 0
    bestPoints.set(attempt.scenarioId, Math.max(bestPoints.get(attempt.scenarioId) ?? 0, points))
  }
  const picked = pickLearningCases({
    cases: learningCases(),
    completedIds,
    inProgress: progress.map((row) => ({ id: row.scenarioId, updatedAt: row.updatedAt.getTime() })),
    bestPoints,
  })
  const next = picked.recommended ?? picked.resume
  const specialtyCases = scenarios.filter((item) => item.specialty === scenario.specialty)
  return {
    streak: { current: after.current, longest: after.longest, increased },
    specialty: {
      name: scenario.specialty,
      completed: specialtyCases.filter((item) => completedIds.has(item.id)).length,
      total: specialtyCases.length,
    },
    nextCase: next && next.id !== scenario.id ? { id: next.id, title: next.title } : null,
  }
}

function emptyAccountReward(partial: Partial<CaseRewardView>): CaseRewardView {
  return {
    awardedNow: 0,
    potential: 0,
    confirmed: true,
    alreadyAwarded: true,
    alreadyStored: false,
    lines: [],
    diagnosisCorrect: false,
    diagnosisBonusOpen: false,
    lifetimeXp: null,
    level: null,
    rank: null,
    previousLevel: null,
    previousRank: null,
    leveledUp: false,
    xpToNext: null,
    nextLevelAt: null,
    maxed: false,
    stars: null,
    scorePercent: null,
    personalBest: false,
    previousBest: null,
    streak: null,
    specialty: null,
    weekly: null,
    nextCase: null,
    reasoningNote: GUIDED_REASONING_NOTE,
    ...partial,
  }
}

async function writeProgressAndScore(
  tx: Db,
  userId: string,
  scenarioId: string,
  score: number,
  firstCompletion: boolean
): Promise<{ totalScore: number; streak: number; scenarioBest: number }> {
  const completed = await tx.scenarioAttempt.findMany({
    where: { userId, scenarioId, status: 'completed' },
    select: { score: true, rubric: true },
  })
  const nextBest = completed.reduce((best, row) => {
    const normalized = normalizeClinicalScore(row.score, row.rubric)
    return Math.max(best, normalized?.points ?? 0)
  }, normalizeClinicalScore(score, null)?.points ?? 0)
  await tx.scenarioProgress.upsert({
    where: { userId_scenarioId: { userId, scenarioId } },
    create: {
      userId,
      scenarioId,
      status: 'completed',
      score: nextBest,
      activeAttemptId: null,
    },
    update: {
      status: 'completed',
      score: nextBest,
      activeAttemptId: null,
    },
  })

  const totalScore = await sumBestScoresPerScenarioFromAttempts(userId, tx)
  const userUpdate: Prisma.UserUpdateInput = { totalScore }
  if (firstCompletion) userUpdate.streak = { increment: 1 }
  const user = await tx.user.update({
    where: { id: userId },
    data: userUpdate,
    select: { totalScore: true, streak: true },
  })
  return {
    totalScore: user.totalScore,
    streak: user.streak,
    scenarioBest: nextBest,
  }
}

export async function completeOwnedAttempt(
  tx: Db,
  input: {
    userId: string
    scenarioId: string
    attemptId: string
    score: number
    feedback: string
    rubric: ClinicalRubricStored
    messages: Prisma.InputJsonValue
    earnedAt?: Date
  }
): Promise<CompletedCaseResult | { missing: true }> {
  await tx.$queryRaw`SELECT "id" FROM "ScenarioAttempt" WHERE "id" = ${input.attemptId} AND "userId" = ${input.userId} FOR UPDATE`

  const attempt = await tx.scenarioAttempt.findFirst({
    where: { id: input.attemptId, userId: input.userId, scenarioId: input.scenarioId },
  })
  if (!attempt) return { missing: true }

  const scenario = scenarios.find((item) => item.id === input.scenarioId)
  if (!scenario) return { missing: true }

  if (attempt.status === 'completed') {
    const snapshot = await practiceSnapshot(tx, input.userId)
    const user = await tx.user.findUnique({
      where: { id: input.userId },
      select: { totalScore: true, streak: true },
    })
    const progress = await tx.scenarioProgress.findUnique({
      where: { userId_scenarioId: { userId: input.userId, scenarioId: input.scenarioId } },
    })
    const score = attempt.score ?? input.score
    const rubric = (attempt.rubric as StoredRubric | null) ?? input.rubric
    const shown = normalizeClinicalScore(score, rubric)
    const context = await learningContext(tx, input.userId, scenario, { omitCaseDay: null })
    const star = starsFor(shown?.points ?? null, shown?.outOf ?? null)
    return {
      score,
      feedback: attempt.feedback ?? input.feedback,
      rubric,
      level: scoreToLevel(shown?.points ?? score),
      totalScore: user?.totalScore ?? 0,
      streak: user?.streak ?? 0,
      scenarioBest: progress?.score ?? score,
      alreadyCompleted: true,
      xp: emptyAccountReward({
        lifetimeXp: snapshot.lifetimeXp,
        level: snapshot.level,
        rank: snapshot.rank,
        previousLevel: snapshot.level,
        previousRank: snapshot.rank,
        xpToNext: snapshot.xpToNext,
        nextLevelAt: snapshot.nextLevelAt,
        maxed: snapshot.maxed,
        diagnosisCorrect: diagnosisCorrectFromRubric(rubric),
        ...star,
        ...context,
      }),
    }
  }

  if (attempt.status !== 'in_progress') return { missing: true }

  await ensureXpRules(tx, input.userId)
  const beforeXp = await lifetimeXp(tx, input.userId)
  const before = practiceProgress(beforeXp)

  const priorRows = await tx.scenarioAttempt.findMany({
    where: { userId: input.userId, scenarioId: input.scenarioId, status: 'completed' },
    select: { score: true, rubric: true },
  })
  let previousBest: number | null = null
  for (const row of priorRows) {
    const normalized = normalizeClinicalScore(row.score, row.rubric)
    const points = normalized?.points ?? 0
    if (previousBest == null || points > previousBest) previousBest = points
  }

  await tx.scenarioAttempt.update({
    where: { id: input.attemptId },
    data: {
      status: 'completed',
      score: input.score,
      feedback: input.feedback,
      rubric: input.rubric as unknown as Prisma.InputJsonValue,
      messages: input.messages,
    },
  })

  const totals = await writeProgressAndScore(
    tx,
    input.userId,
    input.scenarioId,
    input.score,
    priorRows.length === 0
  )

  const savedAt = input.earnedAt ?? new Date()
  const grant = await awardNewCaseXp(tx, input.userId, input.scenarioId, utcDateKey(savedAt), savedAt)
  let engagement: Awaited<ReturnType<typeof import('@/lib/engagement').syncEngagement>> | null = null
  try {
    const { syncEngagement } = await import('@/lib/engagement')
    engagement = await syncEngagement(tx, input.userId, savedAt)
  } catch (error) {
    console.error('case engagement:', error)
  }
  const after = practiceProgress(engagement?.lifetimeXp ?? beforeXp + grant.awardedNow)
  const shown = normalizeClinicalScore(input.score, input.rubric)
  const star = starsFor(shown?.points ?? null, shown?.outOf ?? null)
  const { recordChallengeProgress } = await import('@/lib/communityStore')
  await recordChallengeProgress(tx, {
    userId: input.userId,
    scenarioId: input.scenarioId,
    points: shown?.points ?? input.score,
    correct: diagnosisCorrectFromRubric(input.rubric),
    now: savedAt,
  })
  const context = await learningContext(tx, input.userId, scenario, { omitCaseDay: utcDateKey(savedAt) })
  const preview = previewCaseXp({
    scenarioId: input.scenarioId,
    difficulty: scenario.difficulty,
    diagnosisCorrect: diagnosisCorrectFromRubric(input.rubric),
    perfect: perfectFromAttempt(input.score, input.rubric),
    score: normalizeClinicalScore(input.score, input.rubric)?.points ?? input.score,
  })

  return {
    score: input.score,
    feedback: input.feedback,
    rubric: input.rubric,
    level: scoreToLevel(input.score),
    ...totals,
    alreadyCompleted: false,
    xp: emptyAccountReward({
      awardedNow: grant.awardedNow,
      potential: preview.potential,
      alreadyAwarded: grant.awardedNow === 0 && priorRows.length > 0,
      lines: grant.lines,
      diagnosisCorrect: diagnosisCorrectFromRubric(input.rubric),
      diagnosisBonusOpen: grant.diagnosisBonusOpen,
      lifetimeXp: after.lifetimeXp,
      level: after.level,
      rank: after.rank,
      previousLevel: before.level,
      previousRank: before.rank,
      leveledUp: after.level > before.level,
      xpToNext: after.xpToNext,
      nextLevelAt: after.nextLevelAt,
      maxed: after.maxed,
      personalBest: previousBest != null && (shown?.points ?? 0) > previousBest,
      previousBest,
      ...star,
      ...context,
      weekly: {
        count: grant.weeklyCount,
        goal: XP_CONFIG.weeklyGoal,
        justCompleted: grant.weeklyJustCompleted,
      },
      unlockedAchievements:
        engagement?.fresh.map((item) => ({ id: item.id, title: item.title, rarity: item.rarity })) ?? [],
      missions:
        engagement?.missions.map((mission) => ({
          id: mission.id,
          description: mission.description,
          progress: mission.progress,
          target: mission.target,
          xp: mission.xp,
          complete: mission.complete,
          justAwarded: mission.justAwarded,
        })) ?? [],
      specialty: context.specialty
        ? {
            ...context.specialty,
            stars: engagement?.specialties.find((item) => item.name === context.specialty?.name)?.stars,
          }
        : null,
    }),
  }
}

export type GuestCompletionInput = {
  guestKey: string
  scenarioId: string
  messages: { role: string; content: string }[]
  finalDxId?: string | null
  viewedExamSections?: string[]
  orderedTests?: string[]
  differential?: { dxId: string; note?: string }[]
}

function guestReward(
  scenario: Scenario,
  score: number,
  rubric: StoredRubric,
  alreadyStored: boolean
): CaseRewardView {
  const shown = normalizeClinicalScore(score, rubric)
  const diagnosisCorrect = diagnosisCorrectFromRubric(rubric)
  const preview = previewCaseXp({
    scenarioId: scenario.id,
    difficulty: scenario.difficulty,
    diagnosisCorrect,
    perfect: perfectFromAttempt(score, rubric),
    score: shown?.points ?? score,
  })
  const star = starsFor(shown?.points ?? null, shown?.outOf ?? null)
  const specialtyCases = scenarios.filter((item) => item.specialty === scenario.specialty)
  return emptyAccountReward({
    confirmed: false,
    alreadyAwarded: false,
    alreadyStored,
    potential: preview.potential,
    lines: preview.lines,
    diagnosisCorrect,
    diagnosisBonusOpen: !diagnosisCorrect,
    ...star,
    specialty: {
      name: scenario.specialty,
      completed: 0,
      total: specialtyCases.length,
    },
    nextCase: nextGuestCase(scenario.id),
  })
}

export async function recordGuestCaseCompletion(input: GuestCompletionInput): Promise<
  | { error: 'unknown_scenario' | 'not_guest_case' }
  | {
      score: number
      feedback: string
      rubric: StoredRubric
      level: string
      alreadyStored: boolean
      claimed: boolean
      xp: CaseRewardView
    }
> {
  const scenario = scenarios.find((item) => item.id === input.scenarioId)
  if (!scenario) return { error: 'unknown_scenario' }
  if (!isGuestAccessible(scenario.id)) return { error: 'not_guest_case' }

  const evaluated = evaluatePerformance(input.messages, scenario, {
    finalDxId: input.finalDxId ?? null,
    viewedExamSections: input.viewedExamSections,
    orderedTestIds: input.orderedTests,
    differential: input.differential ?? [],
  })

  const saved = await prisma.$transaction(async (tx) => {
    const inserted = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO "GuestCaseCompletion" (
        "id", "guestKey", "scenarioId", "score", "feedback", "rubric", "createdAt"
      )
      VALUES (
        ${randomUUID()},
        ${input.guestKey},
        ${input.scenarioId},
        ${evaluated.score},
        ${evaluated.feedback},
        ${JSON.stringify(evaluated.rubric)}::jsonb,
        NOW()
      )
      ON CONFLICT ("guestKey", "scenarioId") DO NOTHING
      RETURNING "id"
    `
    const row = await tx.guestCaseCompletion.findUniqueOrThrow({
      where: { guestKey_scenarioId: { guestKey: input.guestKey, scenarioId: input.scenarioId } },
    })
    return { row, alreadyStored: inserted.length === 0 }
  })

  const score = saved.row.score
  const rubric = (saved.row.rubric as StoredRubric | null) ?? evaluated.rubric
  return {
    score,
    feedback: saved.row.feedback ?? evaluated.feedback,
    rubric,
    level: scoreToLevel(normalizeClinicalScore(score, rubric)?.points ?? score),
    alreadyStored: saved.alreadyStored,
    claimed: Boolean(saved.row.claimedAt),
    xp: guestReward(scenario, score, rubric, saved.alreadyStored),
  }
}

/** Copy a verified guest completion onto an account when that case is not already completed. */
export async function adoptGuestCase(
  tx: Db,
  userId: string,
  row: {
    id: string
    scenarioId: string
    score: number
    feedback: string | null
    rubric: Prisma.JsonValue | null
    createdAt: Date
    claimedAt: Date | null
  }
): Promise<{ action: 'adopted' | 'kept-account'; xpGranted: number }> {
  if (row.claimedAt) return { action: 'kept-account', xpGranted: 0 }

  await ensureXpRules(tx, userId)

  const prior = await tx.scenarioAttempt.count({
    where: { userId, scenarioId: row.scenarioId, status: 'completed' },
  })

  if (prior > 0) {
    await tx.guestCaseCompletion.update({
      where: { id: row.id },
      data: { claimedAt: new Date(), claimedByUserId: userId },
    })
    return { action: 'kept-account', xpGranted: 0 }
  }

  const created = await tx.scenarioAttempt.create({
    data: {
      userId,
      scenarioId: row.scenarioId,
      status: 'completed',
      score: row.score,
      feedback: row.feedback,
      rubric: row.rubric === null ? undefined : (row.rubric as Prisma.InputJsonValue),
    },
  })
  await writeProgressAndScore(tx, userId, row.scenarioId, row.score, true)
  const grant = await awardNewCaseXp(
    tx,
    userId,
    row.scenarioId,
    utcDateKey(row.createdAt),
    row.createdAt,
    { [created.id]: row.createdAt }
  )
  await tx.guestCaseCompletion.update({
    where: { id: row.id },
    data: { claimedAt: new Date(), claimedByUserId: userId },
  })
  return { action: 'adopted', xpGranted: grant.awardedNow }
}
