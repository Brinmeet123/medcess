import type { ClinicalRubric200 } from '@/types/debrief'

/** 100-point attempt rubric written before the clinical score moved to 200. */
export type LegacyRubric100 = {
  historyTaking: number
  clinicalReasoning: number
  diagnosticAccuracy: number
  efficiencyAndQuestionSelection: number
}

/** Rubric stored on new attempts. The scale field is how later reads tell 42/200 from an older 42/100. */
export type ClinicalRubricStored = ClinicalRubric200 & {
  scale: 200
}

export type StoredRubric = ClinicalRubricStored | LegacyRubric100

export type NormalizedClinicalScore = {
  points: number
  outOf: 200 | null
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/** Read the rubric or version metadata. The score integer alone is not a scale. */
export function detectScoreScale(rubric: unknown): 100 | 200 | null {
  const row = record(rubric)
  if (!row) return null
  if (row.scale === 200 || row.scale === '200') return 200
  const hasClinical200 =
    typeof row.patientInterview === 'number' &&
    typeof row.diagnosticTesting === 'number' &&
    typeof row.clinicalReasoning === 'number' &&
    typeof row.finalDiagnosis === 'number'
  if (hasClinical200) return 200
  const hasLegacy100 =
    typeof row.historyTaking === 'number' &&
    typeof row.clinicalReasoning === 'number' &&
    typeof row.diagnosticAccuracy === 'number' &&
    typeof row.efficiencyAndQuestionSelection === 'number'
  if (hasLegacy100) return 100
  return null
}

/**
 * Display and comparison value on the 200-point scale when the rubric says which scale was used.
 * A legacy 70/100 becomes 140. A stored 42 with a 200-point rubric stays 42. A bare number is left unchanged.
 */
export function normalizeClinicalScore(
  score: number | null | undefined,
  rubric: unknown
): NormalizedClinicalScore | null {
  if (score == null || !Number.isFinite(score)) return null
  const scale = detectScoreScale(rubric)
  if (scale === 100) return { points: Math.round(score * 2), outOf: 200 }
  if (scale === 200) {
    const row = record(rubric)
    const total = typeof row?.total === 'number' ? row.total : score
    return { points: Math.round(total), outOf: 200 }
  }
  return { points: Math.round(score), outOf: null }
}

export function formatClinicalPoints(points: number, outOf: 200 | null | undefined): string {
  if (outOf === 200) return `${points}/200`
  return String(points)
}

export function clinicalCategorySum(rubric: Pick<
  ClinicalRubric200,
  'patientInterview' | 'diagnosticTesting' | 'clinicalReasoning' | 'finalDiagnosis'
>): number {
  return (
    rubric.patientInterview +
    rubric.diagnosticTesting +
    rubric.clinicalReasoning +
    rubric.finalDiagnosis
  )
}
