export type AttemptFact = {
  scenarioId: string
  specialty: string
  difficulty: string
  at: Date
  points: number
  correct: boolean
  perfect: boolean
}

export type DailyFact = {
  puzzleDate: string
  status: 'solved' | 'failed' | 'gave_up'
  guessCount: number
}

export type XpFact = {
  activityKey: string
  amount: number
  source: string
  earnedAt: Date
}

export type SpecialtyTotal = {
  name: string
  total: number
}

export type EngagementFacts = {
  attempts: AttemptFact[]
  dailies: DailyFact[]
  xp: XpFact[]
  specialties: SpecialtyTotal[]
  /** UTC dates of every completed case, including cases no longer in the library. */
  practiceDates?: string[]
}
