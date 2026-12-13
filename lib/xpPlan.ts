import { utcDateKey } from '@/lib/calendar'
import { detectScoreScale, normalizeClinicalScore } from '@/lib/clinicalScale'
import {
  fullCaseXp,
  caseActivityKey,
  caseDiagnosisKey,
  caseDifficultyKey,
  caseFirstKey,
  caseFirstTopupKey,
  casePerfectKey,
  dayFirstActivityKey,
  dailyFinishActivityKey,
  dailySolveActivityKey,
  dailySuccessActivityKey,
  difficultyBonusLabel,
  difficultyBonusXp,
  XP_CONFIG,
} from '@/lib/xp'

export type PlanAttempt = {
  scenarioId: string
  score: number | null
  rubric: unknown
  updatedAt: Date
}

export type PlannedXp = {
  activityKey: string
  amount: number
  earnedAt: Date
  source: string
  refId: string
  label: string
}

export const GUIDED_REASONING_NOTE =
  'This case has no guided reasoning questions, so the 5 XP question bonus is not used.'

/** Exact final diagnosis on the 200-point rubric. A reasonable alternative does not qualify. */
export function diagnosisCorrectFromRubric(rubric: unknown): boolean {
  if (detectScoreScale(rubric) !== 200) return false
  if (!rubric || typeof rubric !== 'object') return false
  return (rubric as { finalDiagnosis?: unknown }).finalDiagnosis === 30
}

export function perfectFromAttempt(score: number | null, rubric: unknown): boolean {
  const normalized = normalizeClinicalScore(score, rubric)
  return normalized?.outOf === 200 && normalized.points >= 200
}

function hasKey(existing: Map<string, number>, key: string): boolean {
  return existing.has(key)
}

function pushRow(rows: PlannedXp[], row: PlannedXp) {
  if (row.amount > 0) rows.push(row)
}

/**
 * Awards that are not yet stored. Passing the resulting keys back in `existing`
 * returns an empty list, so backfill can run again without a second payout.
 * Day-first and Daily Case rows are optional so a guest preview can show case XP only.
 */
export function missingXpRows(input: {
  attempts: PlanAttempt[]
  dailySolved: { puzzleDate: string; finishedAt: Date }[]
  existing: { activityKey: string; amount: number }[]
  scenarios: { id: string; difficulty: string }[]
  includeDayFirst?: boolean
  includeDaily?: boolean
}): PlannedXp[] {
  const includeDayFirst = input.includeDayFirst !== false
  const includeDaily = input.includeDaily !== false
  const existing = new Map(input.existing.map((row) => [row.activityKey, row.amount]))
  const rows: PlannedXp[] = []
  const byScenario = new Map<string, PlanAttempt[]>()
  const firstCaseByDay = new Map<string, Date>()

  for (const attempt of input.attempts) {
    const list = byScenario.get(attempt.scenarioId) ?? []
    list.push(attempt)
    byScenario.set(attempt.scenarioId, list)
  }

  for (const [scenarioId, attempts] of byScenario) {
    const ordered = [...attempts].sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
    const firstAt = ordered[0]?.updatedAt ?? new Date(0)
    const legacyAmount = existing.get(caseActivityKey(scenarioId)) ?? null
    const firstKey = caseFirstKey(scenarioId)
    const topupKey = caseFirstTopupKey(scenarioId)
    const hasFirst = hasKey(existing, firstKey) || hasKey(existing, topupKey)

    if (legacyAmount == null && !hasFirst) {
      const normalized = normalizeClinicalScore(ordered[0]?.score, ordered[0]?.rubric)
      const clinical = normalized?.outOf === 200 ? normalized.points : 0
      pushRow(rows, {
        activityKey: firstKey,
        amount: fullCaseXp(clinical),
        earnedAt: firstAt,
        source: 'case_first',
        refId: scenarioId,
        label: 'First completion',
      })
    }
  }

  void includeDayFirst
  void includeDaily
  return rows
}

export function previewCaseXp(input: {
  scenarioId: string
  difficulty: string | null
  diagnosisCorrect: boolean
  perfect: boolean
  score?: number
  earnedAt?: Date
}): { potential: number; lines: { key: string; label: string; amount: number }[] } {
  const earnedAt = input.earnedAt ?? new Date(0)
  const total = input.score ?? (input.perfect ? 200 : input.diagnosisCorrect ? 30 : 0)
  const rubric = {
    scale: 200 as const,
    patientInterview: 0,
    diagnosticTesting: 0,
    clinicalReasoning: 0,
    finalDiagnosis: input.diagnosisCorrect ? 30 : 0,
    total,
    performanceLevel: 'Poor' as const,
  }
  const rows = missingXpRows({
    attempts: [{ scenarioId: input.scenarioId, score: total, rubric, updatedAt: earnedAt }],
    dailySolved: [],
    existing: [],
    scenarios: input.difficulty ? [{ id: input.scenarioId, difficulty: input.difficulty }] : [],
    includeDayFirst: false,
    includeDaily: false,
  })
  const lines = rows.map((row) => ({ key: row.activityKey, label: row.label, amount: row.amount }))
  return { potential: lines.reduce((sum, line) => sum + line.amount, 0), lines }
}
