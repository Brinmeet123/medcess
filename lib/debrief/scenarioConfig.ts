import type { Scenario } from '@/data/scenarios'
import { getDebriefConfigForScenario } from '@/data/debriefConfigs'
import type { ScenarioDebriefConfig } from '@/types/debrief'

function fallbackConfigFromScenario(scenario: Scenario): ScenarioDebriefConfig {
  const criticalTests =
    scenario.testOverrides?.filter((t) => t.yield === 'high').map((t) => t.testId) || []
  return {
    keyHistoryQuestions: scenario.patientPersona.keyHistoryPoints.map((p) => p.slice(0, 80)),
    keyExamItems: scenario.physicalExam.map((s) => s.id),
    criticalTests: criticalTests.length ? criticalTests : ['cbc'],
    unnecessaryTests: [],
    mustRecognizeFindings: scenario.patientPersona.keyHistoryPoints.slice(0, 3),
    commonMisses: scenario.teachingPoints.slice(0, 2),
    correctDiagnosisExplanation: scenario.teachingPoints.slice(0, 2),
    differentialComparison: [],
    clinicalPearls: scenario.teachingPoints,
    vocabTerms: [],
  }
}

export function getMergedDebriefConfig(scenario: Scenario): ScenarioDebriefConfig {
  if (scenario.debriefConfig) return scenario.debriefConfig
  const base = getDebriefConfigForScenario(scenario.id)
  if (base) return base
  return fallbackConfigFromScenario(scenario)
}
