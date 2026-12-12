export const DAILY_GUESS_LIMIT = 5

export type DailyStatus = 'in_progress' | 'solved' | 'failed' | 'gave_up'

export type DailyGuess = {
  diagnosisId: string
  label: string
  at: string
}

export type AttemptState = {
  guesses: DailyGuess[]
  status: DailyStatus
  revealedClues: number
}

export type PublicGuess = {
  diagnosisId: string
  label: string
}

export type DailyXpView = {
  confirmed: boolean
  forThisActivity: number
  awardedNow: number
  lifetimeXp: number | null
  level: number | null
  xpToNext: number | null
  nextLevelAt: number | null
}

/**
 * Safe to send to the browser. Answer, explanation, later clues, and aliases
 * are omitted until that attempt is finished.
 */
export type PublicDailyCase = {
  available: boolean
  unscheduled: boolean
  puzzleDate: string
  attemptId: string | null
  puzzleId: string | null
  clues: string[]
  guesses: PublicGuess[]
  remainingGuesses: number
  maxGuesses: number
  status: DailyStatus | 'not_started'
  answer: { id: string; name: string } | null
  explanation: string | null
  relatedCase: { id: string; title: string } | null
  viewer: 'guest' | 'account'
  xp: DailyXpView | null
  message: string | null
}

export type DailyMutationReason = 'ok' | 'blank' | 'unrecognized' | 'duplicate' | 'finished' | 'unscheduled'

export type DailyMutationResponse = {
  consumed: boolean
  reason: DailyMutationReason
  view: PublicDailyCase
}

export function isTerminalStatus(status: DailyStatus | 'not_started'): boolean {
  return status === 'solved' || status === 'failed' || status === 'gave_up'
}
