'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { ArrowRight, CalendarDays, Check, Lightbulb, Sparkles, Target, X, Zap } from 'lucide-react'
import { formatUtcDateLabel } from '@/lib/calendar'
import { buildDailyShareText, formatDailyCaseNumber, shareSquares } from '@/lib/dailyShare'
import { isTerminalStatus, type DailyMutationResponse, type PublicDailyCase } from '@/lib/dailyCase/types'
import { publishPracticeXp } from '@/lib/practiceXpEvents'
import { dailyCaseXp } from '@/lib/xp'
import { clueWords, requestVocabLookup } from '@/lib/vocabLookup'
import DiagnosisGuessInput from '@/components/DiagnosisGuessInput'
import PracticeXpProgress from '@/components/PracticeXpProgress'
import ShareResultsButton from '@/components/ShareResultsButton'
import VocabContextBlock from '@/components/VocabContextBlock'

type Props = {
  initialView: PublicDailyCase
  embedded?: boolean
  caseNumber?: number | null
  streak?: number
}

const REASON_COPY: Record<string, string> = {
  blank: 'Enter a diagnosis before you guess.',
  unrecognized: 'Try choosing a diagnosis from the suggestions. You still have this guess.',
  duplicate: 'You already tried that diagnosis. Take another guess.',
  finished: 'You’ve already finished this case.',
  unscheduled: 'No Daily Case is scheduled for this date.',
}

const ATTEMPT_TILE_STYLES = {
  correct: 'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-500/60 dark:bg-emerald-950 dark:text-emerald-200',
  incorrect: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
  current: 'border-primary-500 bg-primary-100 text-primary-900 ring-2 ring-primary-200/60 dark:border-primary-400 dark:bg-primary-900 dark:text-primary-50 dark:ring-primary-400/25',
  upcoming: 'border-slate-200 bg-white text-slate-600 dark:border-slate-600 dark:bg-medcess-dark-muted dark:text-slate-300',
} as const

function GuessTrack({ view }: { view: PublicDailyCase }) {
  const finished = isTerminalStatus(view.status)
  const status = view.status === 'solved'
    ? `Solved in ${view.guesses.length} ${view.guesses.length === 1 ? 'guess' : 'guesses'}`
    : view.status === 'failed'
      ? 'All guesses used'
      : view.status === 'gave_up'
        ? 'Answer revealed'
        : `${view.remainingGuesses} ${view.remainingGuesses === 1 ? 'guess' : 'guesses'} left`

  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-primary-900 dark:text-primary-100" aria-live="polite">
        {status}
      </p>
      <ol className="grid max-w-[18rem] grid-cols-5 gap-2" aria-label="Guess tracker">
        {Array.from({ length: view.maxGuesses }, (_, index) => {
          const guess = view.guesses[index]
          const state = guess
            ? guess.diagnosisId === view.answer?.id ? 'correct' : 'incorrect'
            : !finished && index === view.guesses.length ? 'current' : 'upcoming'
          const label = state === 'upcoming' ? (finished ? 'unused' : 'available') : state

          return (
            <li
              key={index}
              aria-current={state === 'current' ? 'step' : undefined}
              className={`flex h-10 items-center justify-center rounded-xl border-2 text-sm font-black tabular-nums ${ATTEMPT_TILE_STYLES[state]}`}
            >
              <span className="sr-only">Guess {index + 1}, {label}.</span>
              <span aria-hidden="true">
                {state === 'correct' ? <Check className="size-5" /> : state === 'incorrect' ? <X className="size-5" /> : index + 1}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function VocabularyLookup({ text, puzzleDate, expanded }: { text: string; puzzleDate: string; expanded: boolean }) {
  if (!expanded) return null

  return (
    <div className="mt-3 flex flex-wrap gap-2" data-vocab-lookup>
      {clueWords(text).map((word) => (
        <button
          key={word}
          type="button"
          data-vocab-lookup
          className="min-h-10 rounded-full border border-primary-200 bg-white px-3 text-sm font-medium text-primary-900 hover:bg-primary-50 dark:border-primary-400/30 dark:bg-primary-900 dark:text-primary-100 dark:hover:bg-primary-900"
          onClick={() => requestVocabLookup({ text: word, caseId: `daily:${puzzleDate}`, source: 'daily', mode: 'vocab' })}
        >
          {word}
        </button>
      ))}
    </div>
  )
}

function completionLabel(view: PublicDailyCase): string {
  if (!view.available) return 'Unavailable'
  if (view.status === 'solved') return `Solved in ${view.guesses.length}/${view.maxGuesses}`
  if (view.status === 'failed') return 'Not solved'
  if (view.status === 'gave_up') return 'Answer revealed'
  if (view.status === 'in_progress') return 'In progress'
  return 'Not started'
}

export default function DailyCasePanel({ initialView, embedded = false, caseNumber = null, streak = 0 }: Props) {
  const { data: session } = useSession()
  const [view, setView] = useState(initialView)
  const [note, setNote] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [confirmGiveUp, setConfirmGiveUp] = useState(false)
  const [lookupSection, setLookupSection] = useState<string | null>(null)

  const finished = isTerminalStatus(view.status)
  const saveHref = `/login?callbackUrl=${encodeURIComponent(`/dashboard?daily=${view.puzzleDate}`)}`
  const shareText =
    finished && view.answer
      ? buildDailyShareText({
          caseNumber,
          solved: view.status === 'solved',
          guessCount: view.guesses.length,
          maxGuesses: view.maxGuesses,
          squares: shareSquares(view.guesses, view.answer.id),
          streak,
        })
      : null
  const xpLabel = !view.available
    ? null
    : view.status === 'solved'
      ? `${view.xp?.awardedNow || view.xp?.forThisActivity || dailyCaseXp(true)} XP earned`
      : finished
        ? 'No XP for this result'
        : `${dailyCaseXp(true)} XP available`

  function focusPlay() {
    const form = document.getElementById('daily-case-play')
    form?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    form?.querySelector('input')?.focus()
  }
  const accountId = session?.user?.id
  const confirmedXp = view.viewer === 'account' && view.xp?.confirmed ? view.xp.lifetimeXp : null

  useEffect(() => {
    if (accountId && confirmedXp != null) publishPracticeXp(accountId, confirmedXp)
  }, [accountId, confirmedXp])

  function toggleLookup(section: string) {
    setLookupSection((current) => (current === section ? null : section))
  }

  async function post(url: string, body: Record<string, unknown>) {
    setPending(true)
    setNote(null)
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId: view.attemptId,
          puzzleDate: view.puzzleDate,
          ...body,
        }),
      })
      const payload = (await response.json()) as DailyMutationResponse & { error?: string }
      if (!response.ok || !payload.view) {
        setNote(payload.error ?? 'Something went wrong. Try that again.')
        return
      }
      setView(payload.view)
      setConfirmGiveUp(false)
      if (!payload.consumed && payload.reason && payload.reason !== 'ok') {
        setNote(REASON_COPY[payload.reason] ?? null)
      }
    } catch {
      setNote('Something went wrong. Try that again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section
      className={
        embedded
          ? 'scroll-mt-20'
          : 'bg-primary-50/60 px-4 py-8 dark:bg-medcess-dark-bg sm:px-6 sm:py-12'
      }
      aria-labelledby="daily-case-heading"
    >
      <div
        className={
          embedded
            ? 'rounded-2xl border border-slate-200 bg-white dark:border-medcess-dark-border dark:bg-medcess-dark-card'
            : 'mx-auto max-w-3xl rounded-[1.75rem] border border-primary-200 bg-white shadow-xl shadow-primary-900/10 dark:border-primary-400/25 dark:bg-medcess-dark-card dark:shadow-black/30'
        }
      >
        {embedded ? (
          <header className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 dark:border-medcess-dark-border sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Daily Case</p>
              <h2 id="daily-case-heading" className="medcess-display text-xl text-slate-900 dark:text-white">
                {caseNumber != null ? `Daily Case #${formatDailyCaseNumber(caseNumber)}` : 'Daily Case'}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {completionLabel(view)}
                {view.available ? ` · ${streak}-day Daily Case streak` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              {xpLabel ? (
                <p className="text-sm font-bold tabular-nums text-primary-800 dark:text-primary-200">{xpLabel}</p>
              ) : null}
              {shareText ? (
                <ShareResultsButton text={shareText} />
              ) : view.available && !finished ? (
                <button type="button" className="medcess-btn-primary min-h-11 text-sm" onClick={focusPlay}>
                  Play Daily Case
                </button>
              ) : null}
            </div>
          </header>
        ) : (
        <header className="rounded-t-[1.7rem] bg-medcess-navy px-5 py-6 text-white sm:px-8 sm:py-8">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-primary-200">
                <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
                <time dateTime={view.puzzleDate}>{formatUtcDateLabel(view.puzzleDate)}</time>
              </p>
              <h2 id="daily-case-heading" className="medcess-display text-3xl sm:text-4xl">Daily Case</h2>
              {view.available && <p className="mt-2 max-w-md text-sm leading-relaxed text-primary-100 sm:text-base">Spot the diagnosis. Every miss unlocks a clue.</p>}
            </div>
            <div aria-hidden="true" className="flex size-12 shrink-0 rotate-6 items-center justify-center rounded-2xl bg-primary-200 text-primary-900 shadow-[0_4px_0_0] shadow-primary-800 sm:size-16">
              <Target className="size-7 sm:size-9" strokeWidth={2.5} />
            </div>
          </div>
        </header>
        )}

        <div className={embedded ? 'space-y-5 p-4 sm:p-5' : 'space-y-5 p-5 sm:space-y-6 sm:p-8'}>
          {!view.available ? (
            <p className="text-slate-700 dark:text-slate-200">
              {view.message ?? 'No puzzle is scheduled today. Try a starter case below.'}
            </p>
          ) : (
            <>
              <GuessTrack view={view} />

              <ol className="space-y-3" aria-label="Clues">
                {view.clues.map((clue, index) => {
                  const clueId = `clue-${index}`
                  const expanded = lookupSection === clueId
                  return (
                    <li key={`${view.puzzleDate}-${index}`} className="rounded-2xl border border-primary-100 bg-primary-50/70 p-4 dark:border-primary-400/20 dark:bg-primary-900/40">
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <p className="flex items-center gap-2 text-sm font-bold text-primary-900 dark:text-primary-100">
                          <Lightbulb className="size-4 text-primary-600 dark:text-primary-300" aria-hidden="true" />
                          Clue {index + 1}
                        </p>
                        <button
                          type="button"
                          data-vocab-lookup
                          aria-expanded={expanded}
                          className="min-h-10 text-sm font-semibold text-primary-800 underline-offset-2 hover:underline dark:text-primary-200"
                          onClick={() => toggleLookup(clueId)}
                        >
                          Look up terms
                        </button>
                      </div>
                      <VocabContextBlock source="daily" scenarioId={`daily:${view.puzzleDate}`} text={clue} mode="vocab">
                        <p className="select-text text-base leading-relaxed text-slate-900 dark:text-slate-100">{clue}</p>
                      </VocabContextBlock>
                      <VocabularyLookup text={clue} puzzleDate={view.puzzleDate} expanded={expanded} />
                    </li>
                  )
                })}
              </ol>

              {view.guesses.length > 0 && (
                <ol className="flex flex-wrap gap-2" aria-label="Guess history">
                  {view.guesses.map((guess, index) => {
                    const correct = guess.diagnosisId === view.answer?.id
                    return (
                      <li
                        key={`${guess.diagnosisId}-${index}`}
                        className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${correct ? ATTEMPT_TILE_STYLES.correct : ATTEMPT_TILE_STYLES.incorrect}`}
                      >
                        {correct ? <Check className="size-4 shrink-0" aria-hidden="true" /> : <X className="size-4 shrink-0" aria-hidden="true" />}
                        <span className="sr-only">{correct ? 'Correct guess ' : 'Incorrect guess '}</span>
                        <span className="break-words">{guess.label}</span>
                      </li>
                    )
                  })}
                </ol>
              )}

              {note && (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 dark:border-slate-600 dark:bg-medcess-dark-muted dark:text-slate-100" role="status">
                  {note}
                </p>
              )}

              {!finished && (
                <div className="space-y-3">
                  <DiagnosisGuessInput
                    key={view.guesses.length}
                    formId="daily-case-play"
                    disabled={pending}
                    onSubmit={(guess) => {
                      void post('/api/daily-case/guess', guess)
                    }}
                  />
                  {confirmGiveUp ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="min-h-11 rounded-xl border border-primary-200 px-4 text-sm font-semibold text-primary-900 hover:bg-primary-50 disabled:opacity-60 dark:border-primary-400/30 dark:text-primary-100 dark:hover:bg-primary-900"
                        disabled={pending}
                        onClick={() => void post('/api/daily-case/give-up', {})}
                      >
                        Reveal answer
                      </button>
                      <button
                        type="button"
                        className="min-h-11 px-3 text-sm font-semibold text-primary-800 dark:text-primary-200"
                        onClick={() => setConfirmGiveUp(false)}
                      >
                        Keep guessing
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="min-h-10 text-sm font-semibold text-slate-600 underline-offset-2 hover:underline dark:text-slate-300"
                      onClick={() => setConfirmGiveUp(true)}
                    >
                      Give up and reveal
                    </button>
                  )}
                </div>
              )}

              {finished && view.answer && (
                <div className="space-y-4 rounded-2xl border border-primary-200 bg-primary-50/70 p-4 dark:border-primary-400/30 dark:bg-primary-900/40 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3" role="status">
                    <p className="medcess-display flex items-center gap-2 text-xl text-primary-900 dark:text-primary-100">
                      <Sparkles className="size-5 text-primary-700 dark:text-primary-300" aria-hidden="true" />
                      {view.status === 'solved' ? 'Case cracked!' : 'Case complete'}
                    </p>
                    {view.xp && view.xp.forThisActivity > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary-100 px-3 py-1.5 text-sm font-black tabular-nums text-primary-900 dark:bg-primary-800 dark:text-primary-50">
                        <Zap className="size-4" aria-hidden="true" />
                        +{view.xp.forThisActivity} XP
                      </span>
                    )}
                  </div>
                  {!embedded && view.xp?.confirmed && view.xp.lifetimeXp != null && (
                    <PracticeXpProgress lifetimeXp={view.xp.lifetimeXp} />
                  )}
                  {view.xp && !view.xp.confirmed && view.xp.forThisActivity > 0 && (
                    <p className="text-sm text-primary-900 dark:text-primary-100">
                      Sign in to save {view.xp.forThisActivity} XP for this solve.
                    </p>
                  )}
                  <div className="border-t border-primary-200 pt-4 dark:border-primary-400/25">
                    <VocabContextBlock
                      source="daily"
                      scenarioId={`daily:${view.puzzleDate}`}
                      text={`${view.answer.name}. ${view.explanation ?? ''}`}
                      mode="vocab"
                    >
                      <h3 className="select-text text-lg font-bold text-slate-900 dark:text-slate-100">{view.answer.name}</h3>
                      {view.explanation && (
                        <p className="mt-2 select-text text-sm leading-relaxed text-slate-700 dark:text-slate-200">{view.explanation}</p>
                      )}
                    </VocabContextBlock>
                    <button
                      type="button"
                      data-vocab-lookup
                      aria-expanded={lookupSection === 'answer'}
                      className="mt-1 min-h-10 text-sm font-semibold text-primary-800 underline-offset-2 hover:underline dark:text-primary-200"
                      onClick={() => toggleLookup('answer')}
                    >
                      Look up terms
                    </button>
                    <VocabularyLookup
                      text={`${view.answer.name} ${view.explanation ?? ''}`}
                      puzzleDate={view.puzzleDate}
                      expanded={lookupSection === 'answer'}
                    />
                  </div>
                  {(view.viewer === 'guest' || view.relatedCase) && (
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      {view.viewer === 'guest' && (
                        <Link href={saveHref} className="inline-flex min-h-11 items-center rounded-xl bg-primary-800 px-4 text-sm font-bold text-white hover:bg-primary-900">
                          Save my progress
                        </Link>
                      )}
                      {view.relatedCase && (
                        <Link href={`/scenarios/${view.relatedCase.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-primary-800 underline-offset-2 hover:underline dark:text-primary-200">
                          Play {view.relatedCase.title}
                          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
