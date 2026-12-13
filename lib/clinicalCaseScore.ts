import type { Scenario } from '@/data/scenarios'
import { checkMissingMustNotMiss } from '@/lib/dxEngine'
import { findOffTopicQuestionsFromChat } from '@/lib/offTopicQuestions'
import type { ClinicalFeedbackReport } from '@/types/debrief'
import { resolveScenarioAnswerKey } from './debrief/answerKey'
import { computeClinicalScore200 } from './debrief/clinicalScoring200'
import { doctorBlobFromChat, topicLikelyAsked } from './debrief/debriefRules'
import { getMergedDebriefConfig } from './debrief/scenarioConfig'
import type { ClinicalRubricStored } from './clinicalScale'

export type ClinicalCaseInput = {
  scenario: Scenario
  messages: { role: string; content: string }[]
  finalDxId?: string | null
  viewedExamSections?: string[]
  orderedTestIds?: string[]
  differential?: { dxId: string; note?: string }[]
}

export type ClinicalCaseScore = {
  score: number
  feedback: string
  rubric: ClinicalRubricStored
  level: string
  report: ClinicalFeedbackReport
}

/** One 200-point score for the debrief, the saved attempt, and XP. */
export function scoreClinicalCase(input: ClinicalCaseInput): ClinicalCaseScore {
  const config = getMergedDebriefConfig(input.scenario)
  const answerKey = resolveScenarioAnswerKey(input.scenario, config)
  const doctorBlob = doctorBlobFromChat(input.messages)
  const differential = input.differential ?? []
  const differentialIds = differential.map((item) => item.dxId)
  const redFlagsMissed = input.scenario.patientPersona.redFlags.filter(
    (flag) => !topicLikelyAsked(doctorBlob, flag)
  )
  const report = computeClinicalScore200({
    scenario: input.scenario,
    answerKey,
    doctorBlob,
    doctorMessageCount: input.messages.filter((message) => message.role === 'doctor' || message.role === 'user')
      .length,
    orderedTests: input.orderedTestIds ?? [],
    differentialDetailed: differential.map((item) => ({
      dxId: item.dxId,
      note: item.note,
    })),
    finalDxId: input.finalDxId ?? null,
    redFlagsMissed,
    missingMustNotMissDxIds: checkMissingMustNotMiss(
      differentialIds,
      input.scenario.requiredMustNotMiss
    ),
    offTopicQuestions: findOffTopicQuestionsFromChat(input.messages, input.scenario).map(
      (match) => match.question
    ),
  })

  const rubric: ClinicalRubricStored = { scale: 200, ...report.rubric }
  return {
    score: rubric.total,
    feedback: report.areasForImprovement.slice(0, 4).join(' '),
    rubric,
    level: rubric.performanceLevel,
    report,
  }
}
