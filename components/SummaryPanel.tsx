'use client'

import Link from 'next/link'
import { Scenario } from '@/data/scenarios'
import type { RubricBreakdown } from '@/lib/scoring'
import type { DebriefRubric100 } from '@/types/debrief'
import VocabText from './VocabText'
import VocabContextBlock from './VocabContextBlock'
import { vocab, getVocabTerm } from '@/data/vocab'
import { APP_NAME } from '@/lib/branding'
import PracticeXpProgress from './PracticeXpProgress'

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

export type DebriefXp = {
  confirmed: boolean
  awardedNow: number
  potential: number
  lifetimeXp: number | null
  level: number | null
  xpToNext: number | null
  nextLevelAt: number | null
  alreadyAwarded?: boolean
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
    rubric: RubricBreakdown
  }
  xp?: DebriefXp | null
}

const ratingColors: Record<string, string> = {
  Excellent:
    'bg-green-100 text-green-800 border-green-300 dark:bg-green-950/40 dark:text-green-300 dark:border-green-800/50',
  Good: 'bg-primary-100 text-primary-800 border-primary-200 dark:bg-primary-900/40 dark:text-primary-300 dark:border-primary-400/30',
  'Needs Improvement':
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-medcess-dark-muted dark:text-slate-200 dark:border-medcess-dark-border',
  Poor: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/50',
}

const RUBRIC_ROWS: { key: keyof DebriefRubric100; label: string }[] = [
  { key: 'historyTaking', label: 'History Taking' },
  { key: 'clinicalReasoning', label: 'Clinical Reasoning' },
  { key: 'diagnosticAccuracy', label: 'Diagnostic Accuracy' },
  { key: 'efficiencyAndQuestionSelection', label: 'Efficiency / Question Selection' },
]

function Rubric100Block({
  rubric,
  total,
  levelLabel,
}: {
  rubric: DebriefRubric100
  total: number
  levelLabel: string
}) {
  return (
    <div className="mb-6 rounded-2xl border border-primary-200 bg-primary-50 p-5 shadow-sm dark:border-primary-400/30 dark:bg-primary-900/40">
      <h3 className="medcess-display mb-2 text-lg text-primary-900 dark:text-primary-100">Your score</h3>
      <p className="text-4xl font-black tabular-nums text-slate-900 dark:text-[#F8FAFC]">
        {total}
        <span className="text-2xl font-semibold text-slate-600 dark:text-[#CBD5E1]">/100</span>
      </p>
      <p className="mt-1 text-sm font-bold text-primary-800 dark:text-primary-200">{levelLabel}</p>
      <p className="mb-3 mt-4 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-[#94a3b8]">Rubric</p>
      <ul className="space-y-1.5 text-sm text-slate-700 dark:text-[#CBD5E1]">
        {RUBRIC_ROWS.map(({ key, label }) => (
          <li key={key} className="flex justify-between gap-4 tabular-nums">
            <span>{label}</span>
            <span>
              {rubric[key]}/25
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function LegacyScenarioRubricBlock({
  rubric,
  score,
  level,
  feedback,
}: {
  rubric: RubricBreakdown
  score: number
  level: string
  feedback: string
}) {
  const rows: { label: string; value: number; max: number }[] = [
    { label: 'History Taking', value: rubric.historyTaking, max: 25 },
    { label: 'Clinical Reasoning', value: rubric.clinicalReasoning, max: 25 },
    { label: 'Diagnostic Accuracy', value: rubric.diagnosticAccuracy, max: 25 },
    { label: 'Efficiency / Question Selection', value: rubric.efficiencyAndQuestionSelection, max: 25 },
  ]
  return (
    <div className="mb-6 rounded-2xl border border-primary-200 bg-primary-50 p-5 shadow-sm dark:border-primary-400/30 dark:bg-primary-900/40">
      <h3 className="medcess-display mb-2 text-lg text-primary-900 dark:text-primary-100">Your score</h3>
      <p className="text-4xl font-black tabular-nums text-slate-900 dark:text-[#F8FAFC]">
        {score}
        <span className="text-2xl font-semibold text-slate-600 dark:text-[#CBD5E1]">/100</span>
      </p>
      <p className="mt-1 text-sm font-bold text-primary-800 dark:text-primary-200">{level}</p>
      {feedback ? (
        <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-[#CBD5E1]">{feedback}</p>
      ) : null}
      <p className="mb-3 mt-4 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-[#94a3b8]">Rubric</p>
      <ul className="space-y-1.5 text-sm text-slate-700 dark:text-[#CBD5E1]">
        {rows.map((r) => (
          <li key={r.label} className="flex justify-between gap-4 tabular-nums">
            <span>{r.label}</span>
            <span>
              {r.value}/{r.max}
            </span>
          </li>
        ))}
      </ul>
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

  const rubricFromAssessment = assessment.rubric100
  const rubricFromScenario = scenarioScore?.rubric
  const showDeterministicRubric = rubricFromAssessment && rubricFromAssessment.total >= 0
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
        <h2 className="medcess-display mb-2 text-2xl text-gray-900 dark:text-[#F8FAFC]">Diagnosis report</h2>
        <p className="mb-6 text-sm leading-relaxed text-slate-600 dark:text-[#CBD5E1]">
          {APP_NAME} structured feedback for this run. Each section is limited to a few high-yield points.
        </p>

        {showDeterministicRubric && rubricFromAssessment ? (
          <Rubric100Block
            rubric={rubricFromAssessment}
            total={rubricFromAssessment.total}
            levelLabel={assessment.overallRating}
          />
        ) : scenarioScore && rubricFromScenario ? (
          <LegacyScenarioRubricBlock
            rubric={rubricFromScenario}
            score={scenarioScore.score}
            level={scenarioScore.level}
            feedback={scenarioScore.feedback}
          />
        ) : assessment.totalScore != null ? (
          <div className="mb-6 rounded-xl border border-slate-200 dark:border-[#14345C] bg-slate-50 dark:bg-[#071A33] p-4">
            <h3 className="medcess-display mb-1 text-lg text-slate-900 dark:text-[#F8FAFC]">Score</h3>
            <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-[#F8FAFC]">
              {assessment.totalScore}
              <span className="text-xl font-semibold text-slate-600 dark:text-[#CBD5E1]">/{assessment.maxScore ?? 100}</span>
            </p>
            {assessment.totalScorePercentage != null ? (
              <p className="mt-1 text-sm text-slate-600 dark:text-[#CBD5E1]">{assessment.totalScorePercentage}% overall</p>
            ) : null}
          </div>
        ) : null}

        {xp && (
          <section aria-label="Practice XP" className="mb-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="medcess-display text-lg text-slate-900 dark:text-[#F8FAFC]">
                {xp.confirmed && xp.alreadyAwarded ? 'Practice XP' : 'Case XP'}
              </h3>
              {(!xp.confirmed || xp.awardedNow > 0) && (
                <span className="rounded-full bg-primary-100 px-3 py-1.5 text-sm font-black tabular-nums text-primary-900 dark:bg-primary-800 dark:text-primary-100">
                  {xp.confirmed ? `+${xp.awardedNow} XP` : `${xp.potential} XP to save`}
                </span>
              )}
            </div>
            {xp.confirmed ? (
              <>
                {xp.alreadyAwarded && (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    You’ve already earned this case’s XP.
                  </p>
                )}
                {xp.lifetimeXp != null && <PracticeXpProgress lifetimeXp={xp.lifetimeXp} />}
              </>
            ) : (
              <div className="space-y-3 rounded-2xl bg-primary-50 p-4 ring-1 ring-inset ring-primary-200 dark:bg-primary-900/40 dark:ring-primary-800/60">
                <p className="text-sm text-primary-900 dark:text-primary-100">
                  Sign in to add this first completion to your level progress.
                </p>
                {xp.saveHref && (
                  <Link href={xp.saveHref} className="medcess-btn-primary inline-flex text-sm !px-4 !py-2">
                    Save my progress
                  </Link>
                )}
              </div>
            )}
          </section>
        )}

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

        <div className="mt-8">
          <div className="rounded-2xl border border-primary-200 bg-primary-900 p-5 text-white dark:border-primary-400/30">
            <p className="medcess-display text-lg">What next?</p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Link href="/scenarios" className="medcess-btn-primary flex-1 text-center text-sm">
                Play another case
              </Link>
              <button
                type="button"
                onClick={() => {
                  window.location.href = `/scenarios/${scenario.id}`
                }}
                className="btn-press flex-1 rounded-xl border-2 border-primary-300 px-4 py-3 text-center text-sm font-bold text-white hover:bg-primary-800"
              >
                Try this case again
              </button>
            </div>
          </div>
        </div>
      </VocabContextBlock>
    </div>
  )
}
