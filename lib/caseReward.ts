export type CaseRewardView = {
  awardedNow: number
  potential: number
  confirmed: boolean
  alreadyAwarded: boolean
  alreadyStored: boolean
  lines: { key: string; label: string; amount: number }[]
  diagnosisCorrect: boolean
  diagnosisBonusOpen: boolean
  lifetimeXp: number | null
  level: number | null
  rank: string | null
  previousLevel: number | null
  previousRank: string | null
  leveledUp: boolean
  xpToNext: number | null
  nextLevelAt: number | null
  maxed: boolean
  stars: 0 | 1 | 2 | 3 | null
  scorePercent: number | null
  personalBest: boolean
  previousBest: number | null
  streak: { current: number; longest: number; increased: boolean } | null
  specialty: { name: string; completed: number; total: number; stars?: number } | null
  unlockedAchievements?: { id: string; title: string; rarity: string }[]
  missions?: { id: string; description: string; progress: number; target: number; xp: number; complete: boolean; justAwarded: boolean }[]
  weekly: { count: number; goal: number; justCompleted: boolean } | null
  nextCase: { id: string; title: string } | null
  reasoningNote: string
}
