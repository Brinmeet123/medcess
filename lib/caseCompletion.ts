import { randomUUID } from 'crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { scenarios } from '@/data/scenarios'
import { evaluatePerformance, scoreToLevel, type RubricBreakdown } from '@/lib/scoring'
import { sumBestScoresPerScenarioFromAttempts } from '@/lib/scenarioMastery'
import { caseActivityKey, fullCaseXp } from '@/lib/xp'
import { grantXp, practiceSnapshot } from '@/lib/xpLedger'
import { isGuestAccessible } from '@/lib/caseAccess'

type Db = Prisma.TransactionClient

export type StoredRubric = RubricBreakdown

export type CaseXpPayload = {
  awardedNow: number
  potential: number
  confirmed: boolean
  lifetimeXp: number | null
  level: number | null
  xpToNext: number | null
  nextLevelAt: number | null
  alreadyAwarded: boolean
}

export type CompletedCaseResult = {
  score: number
  feedback: string
  rubric: RubricBreakdown
  level: string
  totalScore: number
  streak: number
  scenarioBest: number
  alreadyCompleted: boolean
  xp: CaseXpPayload
}

function xpPayload(
  snapshot: { lifetimeXp: number; level: number; xpToNext: number | null; nextLevelAt: number | null } | null,
  score: number,
  awardedNow: number,
  confirmed: boolean,
  alreadyAwarded: boolean
): CaseXpPayload {
  return {
    awardedNow,
    potential: fullCaseXp(score),
    confirmed,
    lifetimeXp: snapshot?.lifetimeXp ?? null,
    level: snapshot?.level ?? null,
    xpToNext: snapshot?.xpToNext ?? null,
    nextLevelAt: snapshot?.nextLevelAt ?? null,
    alreadyAwarded,
  }
}

async function writeProgressAndScore(
  tx: Db,
  userId: string,
  scenarioId: string,
  score: number,
  firstCompletion: boolean
): Promise<{ totalScore: number; streak: number; scenarioBest: number }> {
  const progress = await tx.scenarioProgress.findUnique({
    where: { userId_scenarioId: { userId, scenarioId } },
  })
  const nextBest = Math.max(progress?.score ?? 0, score)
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
    rubric: RubricBreakdown
    messages: Prisma.InputJsonValue
    earnedAt?: Date
  }
): Promise<CompletedCaseResult | { missing: true }> {
  await tx.$queryRaw`SELECT "id" FROM "ScenarioAttempt" WHERE "id" = ${input.attemptId} AND "userId" = ${input.userId} FOR UPDATE`

  const attempt = await tx.scenarioAttempt.findFirst({
    where: { id: input.attemptId, userId: input.userId, scenarioId: input.scenarioId },
  })
  if (!attempt) return { missing: true }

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
    const rubric = (attempt.rubric as RubricBreakdown | null) ?? input.rubric
    return {
      score,
      feedback: attempt.feedback ?? input.feedback,
      rubric,
      level: scoreToLevel(score),
      totalScore: user?.totalScore ?? 0,
      streak: user?.streak ?? 0,
      scenarioBest: progress?.score ?? score,
      alreadyCompleted: true,
      xp: xpPayload(snapshot, score, 0, true, true),
    }
  }

  if (attempt.status !== 'in_progress') return { missing: true }

  const priorCompleted = await tx.scenarioAttempt.count({
    where: { userId: input.userId, scenarioId: input.scenarioId, status: 'completed' },
  })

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
    priorCompleted === 0
  )

  let awardedNow = 0
  if (priorCompleted === 0) {
    const grant = await grantXp(
      tx,
      input.userId,
      caseActivityKey(input.scenarioId),
      fullCaseXp(input.score),
      input.earnedAt ?? new Date()
    )
    awardedNow = grant.amount
  }

  const snapshot = await practiceSnapshot(tx, input.userId)
  return {
    score: input.score,
    feedback: input.feedback,
    rubric: input.rubric,
    level: scoreToLevel(input.score),
    ...totals,
    alreadyCompleted: false,
      xp: xpPayload(snapshot, input.score, awardedNow, true, priorCompleted > 0 || awardedNow === 0),
  }
}

export type GuestCompletionInput = {
  guestKey: string
  scenarioId: string
  messages: { role: string; content: string }[]
  finalDxId?: string | null
  viewedExamSections?: string[]
  orderedTests?: string[]
  differential?: { dxId: string }[]
}

export async function recordGuestCaseCompletion(input: GuestCompletionInput): Promise<
  | { error: 'unknown_scenario' | 'not_guest_case' }
  | {
      score: number
      feedback: string
      rubric: RubricBreakdown
      level: string
      alreadyStored: boolean
      claimed: boolean
      xp: CaseXpPayload
    }
> {
  const scenario = scenarios.find((item) => item.id === input.scenarioId)
  if (!scenario) return { error: 'unknown_scenario' }
  if (!isGuestAccessible(scenario.id)) return { error: 'not_guest_case' }

  const evaluated = evaluatePerformance(input.messages, scenario, {
    finalDxId: input.finalDxId ?? null,
    viewedExamSections: input.viewedExamSections,
    orderedTestIds: input.orderedTests,
    differentialIds: input.differential?.map((item) => item.dxId) ?? [],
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
  return {
    score,
    feedback: saved.row.feedback ?? evaluated.feedback,
    rubric: (saved.row.rubric as RubricBreakdown | null) ?? evaluated.rubric,
    level: scoreToLevel(score),
    alreadyStored: saved.alreadyStored,
    claimed: Boolean(saved.row.claimedAt),
    xp: xpPayload(null, score, 0, false, false),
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

  await tx.scenarioAttempt.create({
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
  const grant = await grantXp(tx, userId, caseActivityKey(row.scenarioId), fullCaseXp(row.score), row.createdAt)
  await tx.guestCaseCompletion.update({
    where: { id: row.id },
    data: { claimedAt: new Date(), claimedByUserId: userId },
  })
  return { action: 'adopted', xpGranted: grant.amount }
}
