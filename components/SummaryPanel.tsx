'use client'

import { Scenario } from '@/data/scenarios'
import { formatClinicalPoints, normalizeClinicalScore, detectScoreScale } from '@/lib/clinicalScale'
import { performanceLevelFromScore } from '@/lib/debrief/clinicalScoring200'
import type { ClinicalRubric200, DebriefRubric100 } from '@/types/debrief'
import VocabText from './VocabText'
import VocabContextBlock from './VocabContextBlock'
import { vocab, getVocabTerm } from '@/data/vocab'
import { APP_NAME } from '@/lib/branding'
import CaseReward from './CaseReward'
import type { CaseRewardView } from '@/lib/caseReward'

type DebriefStructured = {
  summary: string
  strengths: string[]
  missedOpportunities: string[]
  correctApproach?: string[]
  improvementTip?: string
  diagnosticReasoning: string[]
  nextStepAdvice: string[]
  clinicalPearls: string[]
  vocabToReview: string[]
}

type AssessmentResult = {
  overallRating: string
  summary: string
  strengths: string[]
  areasForImprovement: string[]
  diagnosisFeedback: string
  missedKeyHistoryPoints: string[]
  testSelectionFeedback: string
  sectionRatings?: {
    history?: string
    exam?: string
    tests?: string
    diagnosis?: string
    communication?: string
  }
  totalScore?: number
  totalScorePercentage?: number
  maxScore?: number
  rubric200?: ClinicalRubric200
  rubric100?: DebriefRubric100
  scoreBreakdown?: {
    history?: number
    exam?: number
    tests?: number
    diagnosis?: number
    communication?: number
  }
  debriefStructured?: DebriefStructured
  source?: string
}

export type DebriefXp = CaseRewardView & {
  saveHref?: string
}

type Props = {
  scenario: Scenario
  assessment: AssessmentResult
  clickedTerms?: string[]
  savedTerms?: string[]
  onTermClick?: (term: string) => void
  onTermSave?: (term: string) => void
  scenarioScore?: {
    score: number
    level: string
    feedback: string
    rubric: unknown
  }
  xp?: DebriefXp | null
}

const ratingColors: Record<string, string> = {
  Excellent:
    'bg-green-100 text-green-800 border-green-300 dark:bg-green-950/40 dark:text-green-300 dark:border-green-800/50',
  Good: 'bg-primary-100 text-primary-800 border-primary-200 dark:bg-primary-900/40 dark:text-primary-300 dark:border-primary-400/30',
  Fair: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-700/50',
  'Needs Improvement':
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-medcess-dark-muted dark:text-slate-200 dark:border-medcess-dark-border',
  Poor: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/50',
}

const CLINICAL_ROWS: { key: keyof Pick<ClinicalRubric200, 'patientInterview' | 'diagnosticTesting' | 'clinicalReasoning' | 'finalDiagnosis'>; label: string; max: number }[] = [
  { key: 'patientInterview', label: 'Patient Interview', max: 60 },
  { key: 'diagnosticTesting', label: 'Diagnostic Testing', max: 60 },
  { key: 'clinicalReasoning', label: 'Clinical Reasoning', max: 50 },
  { key: 'finalDiagnosis', label: 'Final Diagnosis', max: 30 },
]

function ClinicalScoreBlock({
  rubric,
  levelLabel,
}: {
  rubric: ClinicalRubric200
  levelLabel: string
}) {
  return (
    <div className="mb-6 rounded-2xl border border-primary-200 bg-primary-50 p-5 shadow-sm dark:border-primary-400/30 dark:bg-primary-900/40">
      <h3 className="medcess-display mb-2 text-lg text-primary-900 dark:text-primary-100">Overall Clinical Score</h3>
      <p className="text-4xl font-black tabular-nums text-slate-900 dark:text-[#F8FAFC]">
        {rubric.total}
        <span className="text-2xl font-semibold text-slate-600 dark:text-[#CBD5E1]">/200</span>
      </p>
      <p className="mt-1 text-sm font-bold text-primary-800 dark:text-primary-200">{levelLabel}</p>
      <ul className="mt-4 space-y-1.5 text-sm text-slate-700 dark:text-[#CBD5E1]">
        {CLINICAL_ROWS.map(({ key, label, max }) => (
          <li key={key} className="flex justify-between gap-4 tabular-nums">
            <span>{label}</span>
            <span>
              {rubric[key]}/{max}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function EquivalentLegacyScore({
  points,
  level,
  feedback,
}: {
  points: number
  level: string
  feedback: string
}) {
  return (
    <div className="mb-6 rounded-2xl border border-primary-200 bg-primary-50 p-5 shadow-sm dark:border-primary-400/30 dark:bg-primary-900/40">
      <h3 className="medcess-display mb-2 text-lg text-primary-900 dark:text-primary-100">Overall Clinical Score</h3>
      <p className="text-4xl font-black tabular-nums text-slate-900 dark:text-[#F8FAFC]">
        {points}
        <span className="text-2xl font-semibold text-slate-600 dark:text-[#CBD5E1]">/200</span>
      </p>
      <p className="mt-1 text-sm font-bold text-primary-800 dark:text-primary-200">{level}</p>
      <p className="mt-2 text-sm text-slate-600 dark:text-[#CBD5E1]">
        Saved on the earlier 100-point rubric. Shown here as {formatClinicalPoints(points, 200)}.
      </p>
      {feedback ? (
        <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-[#CBD5E1]">{feedback}</p>
      ) : null}
    </div>
  )
}

function dedupeMissed(
  areas: string[],
  missedPoints: string[],
  max: number
): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const s of [...areas, ...missedPoints]) {
    const t = s.trim()
    if (!t || seen.has(t)) continue
    seen.add(t)
    out.push(t)
    if (out.length >= max) break
  }
  return out
}

export default function SummaryPanel({
  scenario,
  assessment,
  clickedTerms = [],
  savedTerms = [],
  onTermClick,
  onTermSave,
  scenarioScore,
  xp,
}: Props) {
  const badges: string[] = []
  if (
    assessment.strengths.some(
      (s) => s.toLowerCase().includes('history') || s.toLowerCase().includes('interview')
    )
  ) {
    badges.push('History Builder')
  }
  if (
    assessment.strengths.some(
      (s) => s.toLowerCase().includes('red flag') || s.toLowerCase().includes('urgent')
    )
  ) {
    badges.push('Red Flag Spotter')
  }
  if (
    assessment.strengths.some(
      (s) => s.toLowerCase().includes('test') || s.toLowerCase().includes('diagnostic')
    )
  ) {
    badges.push('Smart Test Picker')
  }
  if (
    assessment.strengths.some(
      (s) => s.toLowerCase().includes('differential') || s.toLowerCase().includes('diagnosis')
    )
  ) {
    badges.push('Differential Thinker')
  }
  if (
    assessment.strengths.some(
      (s) => s.toLowerCase().includes('communication') || s.toLowerCase().includes('rapport')
    )
  ) {
    badges.push('Clear Communicator')
  }

  const newTermsCount = clickedTerms.length

  const recommendedTerms = vocab
    .filter((term) => {
      const relatedToMissed = assessment.missedKeyHistoryPoints.some(
        (point) =>
          point.toLowerCase().includes(term.term.toLowerCase()) ||
          term.tags.some((tag) => point.toLowerCase().includes(tag))
      )
      const isImportant = term.tags.includes('red-flag') || term.tags.includes('cardiac')
      return (relatedToMissed || isImportant) && !savedTerms.includes(term.term)
    })
    .slice(0, 5)
    .map((term) => term.term)

  const ds = assessment.debriefStructured
  const debriefContext = [
    assessment.summary,
    assessment.strengths.join('\n'),
    assessment.areasForImprovement.join('\n'),
    ds?.correctApproach?.join('\n'),
    ds?.improvementTip,
  ]
    .filter(Boolean)
    .join('\n')

  const clinicalRubric =
    assessment.rubric200 ??
    (scenarioScore && detectScoreScale(scenarioScore.rubric) === 200
      ? (scenarioScore.rubric as ClinicalRubric200)
      : null)
  const legacyEquivalent =
    !clinicalRubric && scenarioScore && detectScoreScale(scenarioScore.rubric) === 100
      ? normalizeClinicalScore(scenarioScore.score, scenarioScore.rubric)
      : null
  const missedCombined = dedupeMissed(
    assessment.areasForImprovement,
    assessment.missedKeyHistoryPoints,
    4
  )
  const correctApproachLines =
    ds?.correctApproach && ds.correctApproach.length > 0
      ? ds.correctApproach.slice(0, 4)
      : (ds?.diagnosticReasoning ?? []).slice(0, 4)

  return (
    <div className="case-panel">
      <VocabContextBlock source="debrief" mode="simplify" scenarioId={scenario.id} text={debriefContext}>
        {xp && <CaseReward reward={xp} scenarioId={scenario.id} />}
        <div id="case-review">
        <h2 className="medcess-display mb-2 text-2xl text-gray-900 dark:text-[#F8FAFC]">Diagnosis report</h2>
        <p className="mb-6 text-sm leading-relaxed text-slate-600 dark:text-[#CBD5E1]">
          {APP_NAME} structured feedback for this run. Each section is limited to a few high-yield points.
        </p>

        {clinicalRubric ? (
          <ClinicalScoreBlock rubric={clinicalRubric} levelLabel={clinicalRubric.performanceLevel} />
        ) : legacyEquivalent ? (
          <EquivalentLegacyScore
            points={legacyEquivalent.points}
            level={performanceLevelFromScore(legacyEquivalent.points)}
            feedback={scenarioScore?.feedback ?? ''}
          />
        ) : assessment.totalScore != null ? (
          <div className="mb-6 rounded-xl border border-slate-200 dark:border-[#14345C] bg-slate-50 dark:bg-[#071A33] p-4">
            <h3 className="medcess-display mb-1 text-lg text-slate-900 dark:text-[#F8FAFC]">Score</h3>
            <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-[#F8FAFC]">
              {assessment.totalScore}
              <span className="text-xl font-semibold text-slate-600 dark:text-[#CBD5E1]">/{assessment.maxScore ?? 200}</span>
            </p>
            {assessment.totalScorePercentage != null ? (
              <p className="mt-1 text-sm text-slate-600 dark:text-[#CBD5E1]">{assessment.totalScorePercentage}% overall</p>
            ) : null}
          </div>
        ) : null}

        <div className="mb-6 rounded-lg border-2 border-primary-200 dark:border-[#14345C] bg-primary-50 dark:bg-medcess-dark-muted p-4">
          <h3 className="medcess-display mb-3 text-lg text-gray-900 dark:text-[#F8FAFC]">Badges</h3>
          {badges.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {badges.map((badge, idx) => (
                <span
                  key={idx}
                  className="rounded-full bg-primary-700 px-4 py-2 text-sm font-medium text-white shadow-sm"
                >
                  {badge}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-600 dark:text-[#CBD5E1]">None this run.</p>
          )}
        </div>

        <div className="mb-6 rounded-lg border border-primary-200 dark:border-primary-800/50 bg-primary-50 dark:bg-[#071A33] p-4">
          <h3 className="mb-3 text-lg font-semibold text-gray-900 dark:text-[#F8FAFC]">Vocabulary</h3>
          <div className="space-y-2">
            <p className="text-sm text-gray-700 dark:text-[#CBD5E1]">
              <strong className="text-gray-900 dark:text-[#F8FAFC]">Clicked:</strong> {newTermsCount}{' '}
              {newTermsCount === 1 ? 'term' : 'terms'}
            </p>
            {savedTerms.length > 0 ? (
              <p className="text-sm text-gray-700 dark:text-[#CBD5E1]">
                <strong className="text-gray-900 dark:text-[#F8FAFC]">Saved:</strong> {savedTerms.length}{' '}
                {savedTerms.length === 1 ? 'term' : 'terms'}
              </p>
            ) : null}
            {recommendedTerms.length > 0 ? (
              <div className="mt-3">
                <p className="mb-2 text-sm font-medium text-gray-900 dark:text-[#F8FAFC]">Worth another look:</p>
                <div className="flex flex-wrap gap-2">
                  {recommendedTerms.map((term) => {
                    const termData = getVocabTerm(term)
                    return termData ? (
                      <button
                        key={term}
                        type="button"
                        onClick={() => onTermClick?.(term)}
                        className="rounded-md border border-primary-300 dark:border-primary-600 bg-white dark:bg-[#0a1f3d] px-3 py-1 text-sm text-primary-700 dark:text-primary-300 transition hover:bg-primary-100 dark:hover:bg-primary-900/50"
                      >
                        {termData.display}
                      </button>
                    ) : null
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div
          className={`mb-4 rounded-lg border-2 p-3 ${ratingColors[assessment.overallRating] || ratingColors.Good}`}
        >
          <p className="text-sm font-semibold">Overall: {assessment.overallRating}</p>
        </div>

        <div className="mb-4 rounded-lg border border-slate-100 dark:border-[#14345C] bg-slate-50/80 dark:bg-[#071A33] p-3">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94a3b8]">Summary</h3>
          <p className="text-sm text-slate-800 dark:text-[#CBD5E1]">
            <VocabText text={assessment.summary} onTermClick={onTermClick} onTermSave={onTermSave} />
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/30 p-4">
            <h3 className="mb-2 text-base font-semibold text-emerald-900 dark:text-emerald-300">What You Did Well</h3>
            {assessment.strengths.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-[#CBD5E1]">No items listed.</p>
            ) : (
              <ul className="list-inside list-disc space-y-1 text-sm text-gray-700 dark:text-[#CBD5E1]">
                {assessment.strengths.slice(0, 4).map((strength, idx) => (
                  <li key={idx}>
                    <VocabText
                      text={strength}
                      onTermClick={onTermClick}
                      onTermSave={onTermSave}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-xl border border-primary-200 bg-primary-50 dark:border-primary-400/30 dark:bg-primary-900/40 p-4">
            <h3 className="mb-2 text-base font-semibold text-primary-900 dark:text-primary-100">What You Missed</h3>
            {missedCombined.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-[#CBD5E1]">No major gaps flagged.</p>
            ) : (
              <ul className="list-inside list-disc space-y-1 text-sm text-gray-700 dark:text-[#CBD5E1]">
                {missedCombined.map((area, idx) => (
                  <li key={idx}>
                    <VocabText text={area} onTermClick={onTermClick} onTermSave={onTermSave} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#14345C] bg-slate-50/80 dark:bg-[#071A33] p-4">
            <h3 className="mb-2 text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">Correct Approach</h3>
            {correctApproachLines.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-[#CBD5E1]">No extra teaching lines for this case.</p>
            ) : (
              <ul className="list-inside list-disc space-y-1 text-sm text-gray-700 dark:text-[#CBD5E1]">
                {correctApproachLines.map((line, idx) => (
                  <li key={idx}>
                    <VocabText text={line} onTermClick={onTermClick} onTermSave={onTermSave} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {ds?.improvementTip ? (
          <div className="mt-4 rounded-lg border border-slate-200 dark:border-[#14345C] bg-white dark:bg-[#0a1f3d] p-4 text-sm text-slate-800 dark:text-[#CBD5E1]">
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-[#94a3b8]">
              Next step
            </h3>
            <p>
              <VocabText text={ds.improvementTip} onTermClick={onTermClick} onTermSave={onTermSave} />
            </p>
          </div>
        ) : null}

        {ds?.vocabToReview && ds.vocabToReview.length > 0 ? (
          <div className="mt-4 rounded-lg border border-slate-200 dark:border-[#14345C] bg-slate-50 dark:bg-[#071A33] p-4">
            <h3 className="mb-1 text-sm font-semibold text-gray-900 dark:text-[#F8FAFC]">Vocabulary to review</h3>
            <p className="text-sm text-gray-700 dark:text-[#CBD5E1]">{ds.vocabToReview.join(', ')}</p>
          </div>
        ) : null}

        </div>
      </VocabContextBlock>
    </div>
  )
}
