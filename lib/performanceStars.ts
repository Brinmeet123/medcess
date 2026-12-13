/** Stars for a clinical score. The 200-point rubric is unchanged; this is only a reading of it. */
export function performanceStars(percent: number): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(percent) || percent < 60) return 0
  if (percent < 80) return 1
  if (percent < 90) return 2
  return 3
}

export function percentFromPoints(points: number, outOf: number | null | undefined): number | null {
  if (!outOf || outOf <= 0 || !Number.isFinite(points)) return null
  return (points / outOf) * 100
}
