import type { Scenario } from '@/data/scenarios'
import { performanceLevelFromScore } from '@/lib/debrief/clinicalScoring200'
import { scoreClinicalCase } from '@/lib/clinicalCaseScore'
import type { ClinicalRubricStored, LegacyRubric100 } from '@/lib/clinicalScale'

export type RubricBreakdown = LegacyRubric100

export type PerformanceEvaluation = {
  score: number
  feedback: string
  rubric: ClinicalRubricStored
  level: string
}

type Message = { role: string; content: string }

export type ScoringContext = {
  finalDxId?: string | null
  viewedExamSections?: string[]
  orderedTestIds?: string[]
  differentialIds?: string[]
  differential?: { dxId: string; note?: string }[]
}

export function scoreToLevel(score: number): string {
  return performanceLevelFromScore(score)
}

export function evaluatePerformance(
  messages: Message[],
  scenario: Scenario,
  context: ScoringContext = {}
): PerformanceEvaluation {
  const differential =
    context.differential ??
    (context.differentialIds ?? []).map((dxId) => ({ dxId }))
  const scored = scoreClinicalCase({
    scenario,
    messages,
    finalDxId: context.finalDxId,
    viewedExamSections: context.viewedExamSections,
    orderedTestIds: context.orderedTestIds,
    differential,
  })
  return {
    score: scored.score,
    feedback: scored.feedback,
    rubric: scored.rubric,
    level: scored.level,
  }
}
