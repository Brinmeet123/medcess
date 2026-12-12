import { scenarios } from '@/data/scenarios'
import { getPuzzleByDate, getPuzzleById, type DailyPuzzle } from '@/data/dailyCases'
import { utcDateKey } from '@/lib/calendar'
import { diagnosisLabel } from '@/lib/diagnosisMatch'
import { DAILY_GUESS_LIMIT, isTerminalStatus, type AttemptState, type PublicDailyCase } from '@/lib/dailyCase/types'
import { dailyCaseXp } from '@/lib/xp'

export function unavailableDailyCase(date: string, viewer: PublicDailyCase['viewer']): PublicDailyCase {
  return {
    available: false,
    unscheduled: true,
    puzzleDate: date,
    attemptId: null,
    puzzleId: null,
    clues: [],
    guesses: [],
    remainingGuesses: DAILY_GUESS_LIMIT,
    maxGuesses: DAILY_GUESS_LIMIT,
    status: 'not_started',
    answer: null,
    explanation: null,
    relatedCase: null,
    viewer,
    xp: null,
    message: 'No Daily Case is scheduled for this date. The starter cases below are still open.',
  }
}

export function toPublicDailyCase(input: {
  puzzle: DailyPuzzle | null
  date: string
  attempt: ({ id: string } & AttemptState) | null
  viewer: PublicDailyCase['viewer']
  xpConfirmed: boolean
  awardedNow: number
  lifetimeXp: number | null
  level: number | null
  xpToNext: number | null
  nextLevelAt: number | null
}): PublicDailyCase {
  const { puzzle, attempt, viewer } = input
  if (!puzzle) return unavailableDailyCase(input.date, viewer)

  const status = attempt?.status ?? 'not_started'
  const terminal = isTerminalStatus(status)
  const revealed = attempt?.revealedClues ?? 1
  const clues = puzzle.clues.slice(0, Math.max(0, revealed))
  const related = terminal && puzzle.relatedScenarioId
    ? scenarios.find((scenario) => scenario.id === puzzle.relatedScenarioId)
    : undefined
  const answerName = terminal ? diagnosisLabel(puzzle.diagnosisId) : null

  return {
    available: true,
    unscheduled: false,
    puzzleDate: puzzle.date,
    attemptId: attempt?.id ?? null,
    puzzleId: puzzle.id,
    clues,
    guesses: (attempt?.guesses ?? []).map((guess) => ({
      diagnosisId: guess.diagnosisId,
      label: guess.label,
    })),
    remainingGuesses: Math.max(0, DAILY_GUESS_LIMIT - (attempt?.guesses.length ?? 0)),
    maxGuesses: DAILY_GUESS_LIMIT,
    status,
    answer: terminal && answerName ? { id: puzzle.diagnosisId, name: answerName } : null,
    explanation: terminal ? puzzle.explanation : null,
    relatedCase: related ? { id: related.id, title: related.title } : null,
    viewer,
    xp: terminal
      ? {
          confirmed: input.xpConfirmed,
          forThisActivity: dailyCaseXp(status === 'solved'),
          awardedNow: input.awardedNow,
          lifetimeXp: input.lifetimeXp,
          level: input.level,
          xpToNext: input.xpToNext,
          nextLevelAt: input.nextLevelAt,
        }
      : null,
    message: null,
  }
}

export function puzzleForAttempt(puzzleId: string, puzzleDate: string): DailyPuzzle | null {
  return getPuzzleById(puzzleId) ?? getPuzzleByDate(puzzleDate)
}

export function todayKey(now: Date = new Date()): string {
  return utcDateKey(now)
}
