/**
 * Account XP. One configuration for full cases and the Daily Case.
 *
 * Full case, first completion only: 40 XP plus up to 20 XP from the rubric.
 * The stored clinical score is 0–100 (four bands × 25). The product rule is
 * “about 1 XP per 10 points of a 200-point rubric,” so the bonus is
 * round(score / 5), capped at 20. A perfect 100 is worth 60 XP total.
 *
 * Daily Case, once per UTC day: 10 XP for finishing and 10 XP for solving.
 * Finishing means solved, five wrong guesses, or give-up. Solving is a correct guess.
 *
 * Practice levels: 1 at 0 XP, 2 at 40, 3 at 160, 4 at 300. Level 4 is the top
 * milestone defined here.
 *
 * The weekly goal counts distinct completed activities in the current UTC week
 * (see lib/calendar.ts): a first full-case completion, or a finished Daily Case.
 * Replays and the solve bonus do not add a second activity. The legacy `streak`
 * field is not an XP source and is not redefined here.
 */

export const XP_CONFIG = {
  fullCaseBase: 40,
  rubricBonusMax: 20,
  dailyFinish: 10,
  dailySolve: 10,
  weeklyGoal: 3,
} as const

export const PRACTICE_LEVELS = [
  { level: 1, minXp: 0 },
  { level: 2, minXp: 40 },
  { level: 3, minXp: 160 },
  { level: 4, minXp: 300 },
] as const

export type PracticeProgress = {
  level: number
  lifetimeXp: number
  nextLevelAt: number | null
  xpToNext: number | null
}

export function rubricBonusXp(score: number): number {
  if (!Number.isFinite(score)) return 0
  const capped = Math.max(0, Math.min(100, score))
  return Math.min(XP_CONFIG.rubricBonusMax, Math.round(capped / 5))
}

export function fullCaseXp(score: number): number {
  return XP_CONFIG.fullCaseBase + rubricBonusXp(score)
}

export function dailyCaseXp(solved: boolean): number {
  return XP_CONFIG.dailyFinish + (solved ? XP_CONFIG.dailySolve : 0)
}

export function caseActivityKey(scenarioId: string): string {
  return `case:${scenarioId}`
}

export function dailyFinishActivityKey(puzzleDate: string): string {
  return `daily:${puzzleDate}:finish`
}

export function dailySolveActivityKey(puzzleDate: string): string {
  return `daily:${puzzleDate}:solve`
}

export function practiceProgress(lifetimeXp: number): PracticeProgress {
  const xp = Math.max(0, Math.floor(lifetimeXp))
  let current: (typeof PRACTICE_LEVELS)[number] = PRACTICE_LEVELS[0]
  for (const step of PRACTICE_LEVELS) {
    if (xp >= step.minXp) current = step
  }
  const next = PRACTICE_LEVELS.find((step) => step.level === current.level + 1) ?? null
  return {
    level: current.level,
    lifetimeXp: xp,
    nextLevelAt: next ? next.minXp : null,
    xpToNext: next ? Math.max(0, next.minXp - xp) : null,
  }
}

/** Fill within the current level. At 100 XP, Level 2 spans 40–160, so the bar is 60/120. */
export type LevelMeter = PracticeProgress & {
  earnedInLevel: number
  levelSpan: number | null
  percent: number
  maxLevel: boolean
}

export function levelMeter(lifetimeXp: number): LevelMeter {
  const progress = practiceProgress(lifetimeXp)
  const current = PRACTICE_LEVELS.find((step) => step.level === progress.level) ?? PRACTICE_LEVELS[0]
  const earnedInLevel = progress.lifetimeXp - current.minXp
  const levelSpan = progress.nextLevelAt === null ? null : progress.nextLevelAt - current.minXp
  return {
    ...progress,
    earnedInLevel,
    levelSpan,
    percent: levelSpan === null || levelSpan <= 0 ? 100 : Math.min(100, (earnedInLevel / levelSpan) * 100),
    maxLevel: levelSpan === null,
  }
}

export type ActivityAward = {
  activityKey: string
  earnedAt: Date
}

/** Distinct finished activities inside one UTC week. */
export function countWeeklyActivities(
  awards: ActivityAward[],
  range: { start: Date; end: Date }
): number {
  const seen = new Set<string>()
  for (const award of awards) {
    const time = award.earnedAt.getTime()
    if (time < range.start.getTime() || time >= range.end.getTime()) continue
    if (award.activityKey.startsWith('case:')) {
      seen.add(award.activityKey)
      continue
    }
    if (award.activityKey.startsWith('daily:') && award.activityKey.endsWith(':finish')) {
      seen.add(award.activityKey.slice(0, -':finish'.length))
    }
  }
  return seen.size
}
