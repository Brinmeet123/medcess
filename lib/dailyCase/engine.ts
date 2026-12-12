import { DAILY_GUESS_LIMIT, type AttemptState, type DailyGuess, type DailyStatus } from '@/lib/dailyCase/types'

export function freshAttemptState(): AttemptState {
  return { guesses: [], status: 'in_progress', revealedClues: 1 }
}

export function isTerminal(status: DailyStatus): boolean {
  return status !== 'in_progress'
}

export function applyDiagnosisGuess(
  state: AttemptState,
  guess: DailyGuess,
  answerId: string,
  clueCount: number
): { state: AttemptState; consumed: boolean; reason: 'ok' | 'duplicate' | 'finished' } {
  if (isTerminal(state.status)) {
    return { state, consumed: false, reason: 'finished' }
  }
  if (state.guesses.some((existing) => existing.diagnosisId === guess.diagnosisId)) {
    return { state, consumed: false, reason: 'duplicate' }
  }

  const guesses = [...state.guesses, guess]
  if (guess.diagnosisId === answerId) {
    return {
      consumed: true,
      reason: 'ok',
      state: {
        guesses,
        status: 'solved',
        revealedClues: state.revealedClues,
      },
    }
  }

  const wrongCount = guesses.length
  return {
    consumed: true,
    reason: 'ok',
    state: {
      guesses,
      status: wrongCount >= DAILY_GUESS_LIMIT ? 'failed' : 'in_progress',
      revealedClues: Math.min(clueCount, 1 + wrongCount),
    },
  }
}

export function applyGiveUp(state: AttemptState): { state: AttemptState; changed: boolean } {
  if (isTerminal(state.status)) return { state, changed: false }
  return {
    changed: true,
    state: { ...state, status: 'gave_up' },
  }
}

export type ResumeCandidate = {
  status: string
  puzzleDate: string
  updatedAt: Date
}

/**
 * An open attempt stays on the puzzle it started, including after UTC midnight.
 * A finished attempt is shown for an explicit date, otherwise for today.
 */
export function selectResumeAttempt<T extends ResumeCandidate>(
  attempts: T[],
  today: string,
  focusDate?: string | null
): T | null {
  if (focusDate) {
    const focused = attempts.find((attempt) => attempt.puzzleDate === focusDate)
    if (focused) return focused
  }
  const open = attempts
    .filter((attempt) => attempt.status === 'in_progress')
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  if (open.length > 0) return open[0]
  return attempts.find((attempt) => attempt.puzzleDate === today) ?? null
}
