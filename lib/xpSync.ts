import type { Prisma } from '@prisma/client'
import { scenarios } from '@/data/scenarios'
import { utcDateKey, utcWeekRange } from '@/lib/calendar'
import { prisma } from '@/lib/prisma'
import {
  caseDiagnosisKey,
  countWeeklyActivities,
  XP_CONFIG,
  XP_RULES_VERSION,
} from '@/lib/xp'
import { diagnosisCorrectFromRubric, missingXpRows, type PlannedXp } from '@/lib/xpPlan'
import { grantXp } from '@/lib/xpLedger'

type Db = Prisma.TransactionClient | typeof prisma

export type FocusGrant = {
  awardedNow: number
  lines: { key: string; label: string; amount: number }[]
  diagnosisBonusOpen: boolean
  weeklyCount: number
  weeklyJustCompleted: boolean
}

async function loadXpInputs(tx: Db, userId: string) {
  const [attempts, dailies, awards] = await Promise.all([
    tx.scenarioAttempt.findMany({
      where: { userId, status: 'completed' },
      select: { id: true, scenarioId: true, score: true, rubric: true, updatedAt: true },
    }),
    tx.dailyCaseAttempt.findMany({
      where: { ownerKey: userId, status: 'solved' },
      select: { puzzleDate: true, finishedAt: true, updatedAt: true },
    }),
    tx.xpAward.findMany({
      where: { userId },
      select: { activityKey: true, amount: true, earnedAt: true },
    }),
  ])
  return { attempts, dailies, awards }
}

function plannedRows(
  loaded: Awaited<ReturnType<typeof loadXpInputs>>,
  includeDayFirst = true,
  earnedAtOverrides?: Record<string, Date>
): PlannedXp[] {
  return missingXpRows({
    attempts: loaded.attempts.map((attempt) => ({
      scenarioId: attempt.scenarioId,
      score: attempt.score,
      rubric: attempt.rubric,
      updatedAt: earnedAtOverrides?.[attempt.id] ?? attempt.updatedAt,
    })),
    dailySolved: loaded.dailies.map((row) => ({
      puzzleDate: row.puzzleDate,
      finishedAt: row.finishedAt ?? row.updatedAt,
    })),
    existing: loaded.awards.map((row) => ({ activityKey: row.activityKey, amount: row.amount })),
    scenarios: scenarios.map((scenario) => ({ id: scenario.id, difficulty: scenario.difficulty })),
    includeDayFirst,
  })
}

async function insertPlanned(tx: Db, userId: string, rows: PlannedXp[]): Promise<PlannedXp[]> {
  const inserted: PlannedXp[] = []
  for (const row of rows) {
    const grant = await grantXp(tx, userId, row.activityKey, row.amount, row.earnedAt, {
      source: row.source,
      refId: row.refId,
    })
    if (grant.granted) inserted.push(row)
  }
  return inserted
}

/** Fill historical awards once. Unique keys make a second pass a no-op. */
export async function ensureXpRules(tx: Db, userId: string): Promise<void> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { xpRulesVersion: true },
  })
  if (!user || user.xpRulesVersion >= XP_RULES_VERSION) return
  const loaded = await loadXpInputs(tx, userId)
  await insertPlanned(tx, userId, plannedRows(loaded))
  await tx.user.update({
    where: { id: userId },
    data: { xpRulesVersion: XP_RULES_VERSION },
  })
}

/**
 * Grant whatever this completed case newly qualifies for.
 * Call ensureXpRules before the attempt is marked completed so older cases
 * are not folded into this result.
 */
export async function awardNewCaseXp(
  tx: Db,
  userId: string,
  scenarioId: string,
  focusDay: string,
  now: Date = new Date(),
  earnedAtOverrides?: Record<string, Date>
): Promise<FocusGrant> {
  const loaded = await loadXpInputs(tx, userId)
  const planned = plannedRows(loaded, true, earnedAtOverrides).filter(
    (row) => row.refId === scenarioId || (row.source === 'day_first' && row.refId === focusDay)
  )
  const inserted = await insertPlanned(tx, userId, planned)
  const awardedNow = inserted.reduce((sum, row) => sum + row.amount, 0)
  const diagnosisKey = caseDiagnosisKey(scenarioId)
  const alreadyDiagnosis = loaded.awards.some((row) => row.activityKey === diagnosisKey)
  const grantedDiagnosis = inserted.some((row) => row.activityKey === diagnosisKey)
  const correct = loaded.attempts.some(
    (attempt) => attempt.scenarioId === scenarioId && diagnosisCorrectFromRubric(attempt.rubric)
  )
  const week = utcWeekRange(now)
  const beforeCount = countWeeklyActivities(loaded.awards, week)
  const afterCount = countWeeklyActivities(
    [
      ...loaded.awards,
      ...inserted.map((row) => ({ activityKey: row.activityKey, earnedAt: row.earnedAt })),
    ],
    week
  )
  return {
    awardedNow,
    lines: inserted.map((row) => ({ key: row.activityKey, label: row.label, amount: row.amount })),
    diagnosisBonusOpen: !correct && !alreadyDiagnosis && !grantedDiagnosis,
    weeklyCount: afterCount,
    weeklyJustCompleted: beforeCount < XP_CONFIG.weeklyGoal && afterCount >= XP_CONFIG.weeklyGoal,
  }
}

export function focusDayFrom(date: Date): string {
  return utcDateKey(date)
}
