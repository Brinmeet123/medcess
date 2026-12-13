import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { scenarios } from '../data/scenarios'
import { clinicalCategorySum, detectScoreScale, normalizeClinicalScore } from '../lib/clinicalScale'
import { scoreClinicalCase } from '../lib/clinicalCaseScore'
import { buildDeterministicAssessment } from '../lib/debrief/generateDebrief'
import { performanceLevelFromScore } from '../lib/debrief/clinicalScoring200'

const chestPain = scenarios.find((scenario) => scenario.id === 'chest-pain-er')
assert.ok(chestPain)

const guessedDiagnosis = {
  messages: [] as { role: string; content: string }[],
  finalDxId: 'stemi',
  orderedTests: [] as string[],
  differential: [
    { dxId: 'stemi' },
    { dxId: 'pe' },
    { dxId: 'aortic_dissection' },
  ],
}

describe('200-point clinical score', () => {
  it('adds the chest-pain guess breakdown to 42/200', () => {
    const scored = scoreClinicalCase({
      scenario: chestPain,
      messages: guessedDiagnosis.messages,
      finalDxId: guessedDiagnosis.finalDxId,
      orderedTestIds: guessedDiagnosis.orderedTests,
      differential: guessedDiagnosis.differential,
    })
    const debrief = buildDeterministicAssessment({
      scenarioId: chestPain.id,
      chat: guessedDiagnosis.messages,
      orderedTests: guessedDiagnosis.orderedTests,
      differentialDetailed: guessedDiagnosis.differential,
      finalDxId: guessedDiagnosis.finalDxId,
    })

    assert.equal(scored.score, 42)
    assert.equal(debrief.totalScore, 42)
    assert.equal(debrief.maxScore, 200)
    assert.equal(debrief.rubric200.total, scored.rubric.total)
    assert.deepEqual(
      {
        patientInterview: scored.rubric.patientInterview,
        diagnosticTesting: scored.rubric.diagnosticTesting,
        clinicalReasoning: scored.rubric.clinicalReasoning,
        finalDiagnosis: scored.rubric.finalDiagnosis,
      },
      {
        patientInterview: 0,
        diagnosticTesting: 0,
        clinicalReasoning: 12,
        finalDiagnosis: 30,
      }
    )
    assert.equal(clinicalCategorySum(scored.rubric), 42)
    assert.equal(scored.rubric.scale, 200)
    assert.equal(scored.rubric.performanceLevel, 'Poor')
    assert.equal(scored.rubric.scoreCapApplied, undefined)
  })

  it('uses rubric metadata to tell a legacy 70/100 from a 42/200', () => {
    const legacy = {
      historyTaking: 20,
      clinicalReasoning: 15,
      diagnosticAccuracy: 20,
      efficiencyAndQuestionSelection: 15,
    }
    const current = {
      scale: 200,
      patientInterview: 8,
      diagnosticTesting: 12,
      clinicalReasoning: 12,
      finalDiagnosis: 10,
      total: 42,
      performanceLevel: 'Poor' as const,
    }
    assert.equal(detectScoreScale(legacy), 100)
    assert.equal(detectScoreScale(current), 200)
    assert.equal(detectScoreScale(null), null)
    assert.deepEqual(normalizeClinicalScore(70, legacy), { points: 140, outOf: 200 })
    assert.deepEqual(normalizeClinicalScore(42, current), { points: 42, outOf: 200 })
    assert.deepEqual(normalizeClinicalScore(42, null), { points: 42, outOf: null })
    assert.ok((normalizeClinicalScore(70, legacy)?.points ?? 0) > (normalizeClinicalScore(42, current)?.points ?? 0))
    assert.equal(performanceLevelFromScore(140), 'Fair')
    assert.equal(performanceLevelFromScore(180), 'Excellent')
    assert.equal(performanceLevelFromScore(160), 'Good')
    assert.equal(performanceLevelFromScore(130), 'Fair')
    assert.equal(performanceLevelFromScore(100), 'Needs Improvement')
  })
})
