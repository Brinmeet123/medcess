/**
 * Account XP and ranks. One configuration for full cases and the Daily Case.
 *
 * Clinical performance stays on the 200-point score. XP is a separate reward.
 * Amounts below are the only place rewards should be changed.
 *
 * A full case pays each bonus at most once. Replays can still earn a bonus
 * that was missed the first time (a correct diagnosis, a perfect score) and
 * can improve the saved personal best. They cannot mint the same bonus again.
 *
 * Guided-reasoning XP is 5 points per verified question. Current cases do not
 * contain those questions, so that bonus stays at zero until they do.
 *
 * Days and weeks use UTC. See lib/calendar.ts.
 *
 * Ranks are fictional practice titles, not medical credentials.
 */

export const XP_CONFIG = {
  /** Legacy first-completion formula kept so older rows stay explainable. New awards use firstCompletion. */
  fullCaseBase: 40,
  rubricBonusMax: 20,
  firstCompletion: 50,
  correctDiagnosis: 50,
  guidedReasoningQuestion: 5,
  mediumCase: 25,
  hardCase: 50,
  /** Legacy Daily Case rows. New solved cases use dailySuccess. */
  dailyFinish: 10,
  dailySolve: 10,
  dailySuccess: 50,
  perfectScore: 50,
  firstCaseOfDay: 10,
  weeklyGoal: 3,
} as const

/** Bump when backfill must recompute historical awards. Unique keys keep it safe to rerun. */
export const XP_RULES_VERSION = 2

export const RANK_DISCLAIMER = 'Fictional educational rank. Not a medical credential.'

export const RANKS = [
  { level: 1, title: 'Medical Explorer', minXp: 0 },
  { level: 2, title: 'Medical Student', minXp: 250 },
  { level: 3, title: 'Clinical Student', minXp: 500 },
  { level: 4, title: 'Clinical Intern', minXp: 1_000 },
  { level: 5, title: 'Junior Resident', minXp: 1_500 },
  { level: 6, title: 'Senior Resident', minXp: 2_500 },
  { level: 7, title: 'Chief Resident', minXp: 4_000 },
  { level: 8, title: 'Attending Physician', minXp: 6_000 },
  { level: 9, title: 'Medical Specialist', minXp: 10_000 },
  { level: 10, title: 'Master Diagnostician', minXp: 15_000 },
  { level: 11, title: 'Distinguished Diagnostician', minXp: 22_500 },
  { level: 12, title: 'Clinical Legend', minXp: 30_000 },
  { level: 13, title: 'Grand Master', minXp: 50_000 },
  { level: 14, title: 'Medical Virtuoso', minXp: 75_000 },
  { level: 15, title: 'Medcess Legend', minXp: 100_000 },
] as const

export type RankDefinition = (typeof RANKS)[number]

export type PracticeProgress = {
  level: number
  rank: string
  lifetimeXp: number
  nextLevelAt: number | null
  xpToNext: number
  maxed: boolean
}

export type LevelMeter = PracticeProgress & {
  earnedInLevel: number
  levelSpan: number
  percent: number
}

export function guidedReasoningXp(correctCount: number): number {
  if (!Number.isFinite(correctCount) || correctCount <= 0) return 0
  return Math.floor(correctCount) * XP_CONFIG.guidedReasoningQuestion
}

/** Beginner has no bonus. Intermediate is the medium tier. Advanced is the hard tier. */
export function difficultyBonusXp(difficulty: string | null | undefined): number {
  if (difficulty === 'Intermediate') return XP_CONFIG.mediumCase
  if (difficulty === 'Advanced') return XP_CONFIG.hardCase
  return 0
}

export function difficultyBonusLabel(difficulty: string | null | undefined): string | null {
  if (difficulty === 'Intermediate') return 'Medium case bonus'
  if (difficulty === 'Advanced') return 'Hard case bonus'
  return null
}

/** One bonus XP per 10 points on the 200-point rubric, rounded and capped at 20. */
export function rubricBonusXp(score: number): number {
  if (!Number.isFinite(score)) return 0
  const capped = Math.max(0, Math.min(200, score))
  return Math.min(XP_CONFIG.rubricBonusMax, Math.round(capped / 10))
}

/** Legacy formula: 40 XP plus the rubric bonus. New completions use the flat first-completion award. */
export function fullCaseXp(score: number): number {
  return XP_CONFIG.fullCaseBase + rubricBonusXp(score)
}

/** A solved Daily Case is worth 50 XP. A miss or give-up pays nothing new. */
export function dailyCaseXp(solved: boolean): number {
  return solved ? XP_CONFIG.dailySuccess : 0
}

/** Ceiling on a case card: first clear, correct diagnosis, difficulty, and a perfect score. */
export function maxListedCaseXp(difficulty?: string | null): number {
  return XP_CONFIG.firstCompletion + XP_CONFIG.correctDiagnosis + difficultyBonusXp(difficulty) + XP_CONFIG.perfectScore
}

export function caseActivityKey(scenarioId: string): string {
  return `case:${scenarioId}`
}

export function caseFirstKey(scenarioId: string): string {
  return `case:${scenarioId}:first`
}

export function caseFirstTopupKey(scenarioId: string): string {
  return `case:${scenarioId}:first-topup`
}

export function caseDiagnosisKey(scenarioId: string): string {
  return `case:${scenarioId}:diagnosis`
}

export function casePerfectKey(scenarioId: string): string {
  return `case:${scenarioId}:perfect`
}

export function caseDifficultyKey(scenarioId: string): string {
  return `case:${scenarioId}:difficulty`
}

export function dayFirstActivityKey(day: string): string {
  return `day:${day}:first-case`
}

export function dailyFinishActivityKey(puzzleDate: string): string {
  return `daily:${puzzleDate}:finish`
}

export function dailySolveActivityKey(puzzleDate: string): string {
  return `daily:${puzzleDate}:solve`
}

export function dailySuccessActivityKey(puzzleDate: string): string {
  return `daily:${puzzleDate}:success`
}

type ResolvedRank = {
  xp: number
  level: number
  rank: string
  minXp: number
  nextLevelAt: number | null
  maxed: boolean
}

export function resolveRank(lifetimeXp: number): ResolvedRank {
  const xp = Number.isFinite(lifetimeXp) ? Math.max(0, Math.floor(lifetimeXp)) : 0
  let current: RankDefinition = RANKS[0]
  for (const rank of RANKS) {
    if (xp >= rank.minXp) current = rank
    else break
  }
  const next = RANKS.find((rank) => rank.level === current.level + 1) ?? null
  return {
    xp,
    level: current.level,
    rank: current.title,
    minXp: current.minXp,
    nextLevelAt: next?.minXp ?? null,
    maxed: next == null,
  }
}

export function practiceProgress(lifetimeXp: number): PracticeProgress {
  const resolved = resolveRank(lifetimeXp)
  return {
    level: resolved.level,
    rank: resolved.rank,
    lifetimeXp: resolved.xp,
    nextLevelAt: resolved.nextLevelAt,
    xpToNext: resolved.nextLevelAt == null ? 0 : resolved.nextLevelAt - resolved.xp,
    maxed: resolved.maxed,
  }
}

export function levelMeter(lifetimeXp: number): LevelMeter {
  const resolved = resolveRank(lifetimeXp)
  if (resolved.maxed || resolved.nextLevelAt == null) {
    return {
      level: resolved.level,
      rank: resolved.rank,
      lifetimeXp: resolved.xp,
      nextLevelAt: null,
      xpToNext: 0,
      maxed: true,
      earnedInLevel: 100,
      levelSpan: 100,
      percent: 100,
    }
  }
  const earnedInLevel = resolved.xp - resolved.minXp
  const levelSpan = resolved.nextLevelAt - resolved.minXp
  const percent = levelSpan <= 0 ? 0 : Math.max(0, Math.min(100, (earnedInLevel / levelSpan) * 100))
  return {
    level: resolved.level,
    rank: resolved.rank,
    lifetimeXp: resolved.xp,
    nextLevelAt: resolved.nextLevelAt,
    xpToNext: resolved.nextLevelAt - resolved.xp,
    maxed: false,
    earnedInLevel,
    levelSpan,
    percent,
  }
}

export type ActivityAward = {
  activityKey: string
  earnedAt: Date
}

/** One finished case or one finished Daily Case. Bonuses do not add a second activity. */
export function weeklyActivityId(activityKey: string): string | null {
  if (activityKey.startsWith('day:')) return null
  if (activityKey.startsWith('daily:')) {
    const [, date, kind] = activityKey.split(':')
    if (!date) return null
    if (kind === 'finish' || kind === 'success') return `daily:${date}`
    return null
  }
  if (activityKey.startsWith('case:')) {
    const parts = activityKey.slice('case:'.length).split(':')
    if (parts.length === 1 && parts[0]) return `case:${parts[0]}`
    const kind = parts[parts.length - 1]
    if ((kind === 'first' || kind === 'first-topup') && parts[0]) {
      return `case:${parts.slice(0, -1).join(':')}`
    }
    return null
  }
  return null
}

export function countWeeklyActivities(
  awards: ActivityAward[],
  range: { start: Date; end: Date }
): number {
  const seen = new Set<string>()
  for (const award of awards) {
    const time = award.earnedAt.getTime()
    if (time < range.start.getTime() || time >= range.end.getTime()) continue
    const id = weeklyActivityId(award.activityKey)
    if (id) seen.add(id)
  }
  return seen.size
}
