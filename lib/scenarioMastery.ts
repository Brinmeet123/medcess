import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { normalizeClinicalScore } from '@/lib/clinicalScale'

/** UI status: any completed attempt wins over in_progress (replay). */
export type ScenarioDisplayStatus = 'not_started' | 'in_progress' | 'completed'

export type ScenarioSummary = {
  scenarioId: string
  displayStatus: ScenarioDisplayStatus
  bestScore: number | null
  /** 200 when the winning attempt's rubric identifies the scale. */
  bestOutOf: 200 | null
  /** Most recent completed attempt score (for this scenario). */
  lastAttemptScore: number | null
  lastOutOf: 200 | null
}

type Db = Prisma.TransactionClient | typeof prisma

/**
 * Total score = SUM over scenarios of MAX(score) among completed attempts.
 * Only status = 'completed' counts; in_progress ignored.
 */
export async function sumBestScoresPerScenarioFromAttempts(
  userId: string,
  tx?: Prisma.TransactionClient
): Promise<number> {
  const db = (tx ?? prisma) as Db
  const rows = await db.scenarioAttempt.findMany({
    where: { userId, status: 'completed' },
    select: { scenarioId: true, score: true, rubric: true },
  })
  const best = new Map<string, number>()
  for (const row of rows) {
    const normalized = normalizeClinicalScore(row.score, row.rubric)
    const points = normalized?.points ?? 0
    best.set(row.scenarioId, Math.max(best.get(row.scenarioId) ?? 0, points))
  }
  let total = 0
  for (const points of best.values()) total += points
  return total
}

type Agg = {
  hasCompleted: boolean
  hasInProgress: boolean
  bestScore: number | null
  bestOutOf: 200 | null
  lastAttemptScore: number | null
  lastOutOf: 200 | null
}

function deriveDisplayStatus(a: Agg): ScenarioDisplayStatus {
  if (a.hasCompleted) return 'completed'
  if (a.hasInProgress) return 'in_progress'
  return 'not_started'
}

/** Aggregate attempts per scenario for one user (in memory; fine for modest attempt volume). */
function aggregateAttempts(
  rows: {
    scenarioId: string
    status: string
    score: number | null
    rubric: unknown
    updatedAt: Date
  }[]
): Map<string, Agg> {
  const map = new Map<string, Agg>()
  for (const r of rows) {
    let cur = map.get(r.scenarioId)
    if (!cur) {
      cur = {
        hasCompleted: false,
        hasInProgress: false,
        bestScore: null,
        bestOutOf: null,
        lastAttemptScore: null,
        lastOutOf: null,
      }
      map.set(r.scenarioId, cur)
    }
    if (r.status === 'in_progress') {
      cur.hasInProgress = true
    }
    if (r.status === 'completed' && r.score != null) {
      cur.hasCompleted = true
      const normalized = normalizeClinicalScore(r.score, r.rubric)
      if (normalized && (cur.bestScore == null || normalized.points > cur.bestScore)) {
        cur.bestScore = normalized.points
        cur.bestOutOf = normalized.outOf
      }
    }
  }
  const lastByScenario = new Map<string, { score: number; outOf: 200 | null; at: Date }>()
  for (const r of rows) {
    if (r.status !== 'completed' || r.score == null) continue
    const prev = lastByScenario.get(r.scenarioId)
    if (!prev || r.updatedAt > prev.at) {
      const normalized = normalizeClinicalScore(r.score, r.rubric)
      lastByScenario.set(r.scenarioId, {
        score: normalized?.points ?? r.score,
        outOf: normalized?.outOf ?? null,
        at: r.updatedAt,
      })
    }
  }
  for (const [id, agg] of map) {
    const last = lastByScenario.get(id)
    if (last) {
      agg.lastAttemptScore = last.score
      agg.lastOutOf = last.outOf
    }
  }
  return map
}

/**
 * DISTINCT scenario_ids with at least one completed attempt (mastery count).
 * Equivalent: SELECT COUNT(DISTINCT scenario_id) FROM scenario_attempts WHERE user_id = $1 AND status = 'completed'
 */
export async function countDistinctCompletedScenarios(userId: string): Promise<number> {
  const grouped = await prisma.scenarioAttempt.groupBy({
    by: ['scenarioId'],
    where: { userId, status: 'completed' },
    _count: { _all: true },
  })
  return grouped.length
}

/** Per-scenario display status + best score from attempts (MAX(score) for completed rows). */
export async function getScenarioSummariesForUser(
  userId: string,
  scenarioIds: string[]
): Promise<Map<string, ScenarioSummary>> {
  if (scenarioIds.length === 0) return new Map()

  const attempts = await prisma.scenarioAttempt.findMany({
    where: { userId, scenarioId: { in: scenarioIds } },
    select: { scenarioId: true, status: true, score: true, rubric: true, updatedAt: true },
  })

  const agg = aggregateAttempts(attempts)
  const out = new Map<string, ScenarioSummary>()

  const emptyAgg: Agg = {
    hasCompleted: false,
    hasInProgress: false,
    bestScore: null,
    bestOutOf: null,
    lastAttemptScore: null,
    lastOutOf: null,
  }

  for (const id of scenarioIds) {
    const a = agg.get(id) ?? emptyAgg
    out.set(id, {
      scenarioId: id,
      displayStatus: deriveDisplayStatus(a),
      bestScore: a.bestScore,
      bestOutOf: a.bestOutOf,
      lastAttemptScore: a.lastAttemptScore,
      lastOutOf: a.lastOutOf,
    })
  }
  return out
}
