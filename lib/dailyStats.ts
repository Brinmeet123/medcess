import type { DailyFact } from '@/lib/engagementFacts'

export type DailyCaseStats = {
  attempted: number
  solved: number
  winPercent: number | null
  distribution: [number, number, number, number, number]
  recent: { puzzleDate: string; solved: boolean; guessCount: number }[]
}

/** Lifetime Daily Case record. The distribution counts solved cases only, by guess number. */
export function summarizeDailyCases(dailies: DailyFact[]): DailyCaseStats {
  const distribution: [number, number, number, number, number] = [0, 0, 0, 0, 0]
  let solved = 0
  for (const row of dailies) {
    if (row.status !== 'solved') continue
    solved += 1
    if (row.guessCount >= 1 && row.guessCount <= 5) distribution[row.guessCount - 1] += 1
  }
  const recent = [...dailies]
    .sort((a, b) => (a.puzzleDate < b.puzzleDate ? 1 : a.puzzleDate > b.puzzleDate ? -1 : 0))
    .slice(0, 7)
    .map((row) => ({
      puzzleDate: row.puzzleDate,
      solved: row.status === 'solved',
      guessCount: row.guessCount,
    }))
  return {
    attempted: dailies.length,
    solved,
    winPercent: dailies.length === 0 ? null : Math.round((solved / dailies.length) * 100),
    distribution,
    recent,
  }
}

export function nextUtcMidnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
}
