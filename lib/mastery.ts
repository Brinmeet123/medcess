export type MasteryStars = 0 | 1 | 2 | 3 | 4 | 5

function ratioAtLeast(completed: number, total: number, percent: number): boolean {
  return total > 0 && completed * 100 >= total * percent
}

/**
 * Five-star specialty mastery from unique completions and the mean best score.
 * `averagePoints` is on the 0–200 clinical scale. Completion alone can earn two stars.
 * Three or more also require the average performance in the spec.
 */
export function masteryStars(completed: number, total: number, averagePoints: number | null): MasteryStars {
  if (total <= 0 || completed <= 0) return 0
  const average = averagePoints ?? 0
  if (completed >= total && average >= 180) return 5
  if (ratioAtLeast(completed, total, 80) && average >= 160) return 4
  if (ratioAtLeast(completed, total, 60) && average >= 140) return 3
  if (ratioAtLeast(completed, total, 40)) return 2
  if (ratioAtLeast(completed, total, 20)) return 1
  return 0
}

export function averagePercent(averagePoints: number | null): number | null {
  if (averagePoints == null) return null
  return Math.round(averagePoints / 2)
}

export function completionPercent(completed: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((completed / total) * 100)
}
