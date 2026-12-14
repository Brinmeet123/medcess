import { utcDateKey, utcWeekRange } from '@/lib/calendar'
import type { AttemptFact, EngagementFacts } from '@/lib/engagementFacts'

export type MissionPeriod = 'daily' | 'weekly'

export type MissionMetric =
  | 'cases'
  | 'unique_cases'
  | 'correct'
  | 'score80'
  | 'score90'
  | 'specialty_case'
  | 'hard_cases'
  | 'specialties'
  | 'daily_solved'
  | 'xp'
  | 'personal_bests'

export type MissionTemplate = {
  id: string
  period: MissionPeriod
  description: string
  xp: number
  target: number
  metric: MissionMetric
  specialty?: string
}

export type MissionProgress = MissionTemplate & {
  progress: number
  complete: boolean
  activityKey: string
  resetsAt: string
}

function hashString(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function windowFor(period: MissionPeriod, now: Date): { start: Date; end: Date; key: string } {
  if (period === 'daily') {
    const key = utcDateKey(now)
    const [year, month, day] = key.split('-').map(Number)
    const start = new Date(Date.UTC(year, month - 1, day))
    const end = new Date(Date.UTC(year, month - 1, day + 1))
    return { start, end, key }
  }
  const week = utcWeekRange(now)
  return { start: week.start, end: week.end, key: utcDateKey(week.start) }
}

function inWindow(at: Date, window: { start: Date; end: Date }): boolean {
  const time = at.getTime()
  return time >= window.start.getTime() && time < window.end.getTime()
}

function attemptsIn(attempts: AttemptFact[], window: { start: Date; end: Date }): AttemptFact[] {
  return attempts.filter((attempt) => inWindow(attempt.at, window))
}

export function missionActivityKey(period: MissionPeriod, periodKey: string, missionId: string): string {
  return `mission:${period}:${periodKey}:${missionId}`
}

function grouped(attempts: AttemptFact[]): Map<string, AttemptFact[]> {
  const map = new Map<string, AttemptFact[]>()
  for (const attempt of attempts) {
    const list = map.get(attempt.scenarioId) ?? []
    list.push(attempt)
    map.set(attempt.scenarioId, list)
  }
  for (const list of map.values()) list.sort((a, b) => a.at.getTime() - b.at.getTime())
  return map
}

export function measureMission(template: MissionTemplate, facts: EngagementFacts, now: Date): number {
  const window = windowFor(template.period, now)
  const inside = attemptsIn(facts.attempts, window)
  if (template.metric === 'cases') return inside.length
  if (template.metric === 'unique_cases') {
    const seen = new Set<string>()
    for (const list of grouped(facts.attempts).values()) {
      if (inWindow(list[0].at, window)) seen.add(list[0].scenarioId)
    }
    return seen.size
  }
  if (template.metric === 'correct') return new Set(inside.filter((attempt) => attempt.correct).map((attempt) => attempt.scenarioId)).size
  if (template.metric === 'score80') return inside.filter((attempt) => attempt.points >= 160).length
  if (template.metric === 'score90') return inside.filter((attempt) => attempt.points >= 180).length
  if (template.metric === 'specialty_case') return inside.filter((attempt) => attempt.specialty === template.specialty).length
  if (template.metric === 'hard_cases') return inside.filter((attempt) => attempt.difficulty === 'Advanced').length
  if (template.metric === 'specialties') return new Set(inside.map((attempt) => attempt.specialty)).size
  if (template.metric === 'daily_solved') {
    const start = utcDateKey(window.start)
    const end = utcDateKey(window.end)
    return facts.dailies.filter((row) => row.status === 'solved' && row.puzzleDate >= start && row.puzzleDate < end).length
  }
  if (template.metric === 'xp') {
    return facts.xp
      .filter((award) => award.source !== 'mission' && !award.activityKey.startsWith('mission:') && inWindow(award.earnedAt, window))
      .reduce((sum, award) => sum + award.amount, 0)
  }
  const groups = grouped(facts.attempts)
  let improved = 0
  for (const list of groups.values()) {
    let best = -1
    let counted = false
    for (const attempt of list) {
      if (best >= 0 && inWindow(attempt.at, window) && attempt.points > best) counted = true
      best = Math.max(best, attempt.points)
    }
    if (counted) improved += 1
  }
  return improved
}

function openSpecialties(facts: EngagementFacts, now: Date): string[] {
  const day = windowFor('daily', now)
  const completedBefore = new Set(
    [...grouped(facts.attempts).values()].filter((list) => list[0].at.getTime() < day.start.getTime()).map((list) => list[0].scenarioId)
  )
  const names = new Set<string>()
  for (const specialty of facts.specialties) {
    if (specialty.total <= 0) continue
    const finished = facts.attempts.filter((attempt) => attempt.specialty === specialty.name && completedBefore.has(attempt.scenarioId))
    const unique = new Set(finished.map((attempt) => attempt.scenarioId)).size
    if (unique < specialty.total) names.add(specialty.name)
  }
  return [...names].sort()
}

function assignedSpecialty(userId: string, day: string, names: string[]): string | null {
  if (names.length === 0) return null
  return names[hashString(`${userId}:${day}:specialty`) % names.length]
}

function notCompletedBefore(facts: EngagementFacts, start: Date): number {
  const started = new Set(
    [...grouped(facts.attempts).values()].filter((list) => list[0].at.getTime() < start.getTime()).map((list) => list[0].scenarioId)
  )
  const library = facts.specialties.reduce((sum, specialty) => sum + specialty.total, 0)
  return Math.max(0, library - started.size)
}

function improvableCases(facts: EngagementFacts, start: Date): number {
  let count = 0
  for (const list of grouped(facts.attempts).values()) {
    const earlier = list.filter((attempt) => attempt.at.getTime() < start.getTime())
    if (earlier.length === 0) continue
    const best = Math.max(...earlier.map((attempt) => attempt.points))
    if (best < 200) count += 1
  }
  return count
}

function chooseMissions(pool: MissionTemplate[], seed: string, count: number): MissionTemplate[] {
  const ranked = [...pool].sort((a, b) => hashString(`${seed}:${a.id}`) - hashString(`${seed}:${b.id}`) || a.id.localeCompare(b.id))
  const picked: MissionTemplate[] = []
  for (const mission of ranked) {
    if (picked.length >= count) break
    const ids = new Set(picked.map((item) => item.id))
    if ((mission.id === 'one-case' && ids.has('two-cases')) || (mission.id === 'two-cases' && ids.has('one-case'))) continue
    if ((mission.id === 'score-80' && ids.has('score-90')) || (mission.id === 'score-90' && ids.has('score-80'))) continue
    picked.push(mission)
  }
  return picked
}

export function assignMissions(input: {
  userId: string
  now: Date
  facts: EngagementFacts
  puzzleDates: string[]
  hasHardCases: boolean
  disabledIds?: readonly string[]
}): MissionTemplate[] {
  const day = windowFor('daily', input.now)
  const week = windowFor('weekly', input.now)
  const specialty = assignedSpecialty(input.userId, day.key, openSpecialties(input.facts, input.now))
  const dailyPool: MissionTemplate[] = [
    { id: 'one-case', period: 'daily', description: 'Complete one clinical case.', xp: 15, target: 1, metric: 'cases' },
    { id: 'two-cases', period: 'daily', description: 'Complete two clinical cases.', xp: 25, target: 2, metric: 'cases' },
    { id: 'one-diagnosis', period: 'daily', description: 'Correctly diagnose one patient.', xp: 20, target: 1, metric: 'correct' },
    { id: 'score-80', period: 'daily', description: 'Earn at least 80% on a clinical case.', xp: 20, target: 1, metric: 'score80' },
    { id: 'score-90', period: 'daily', description: 'Earn at least 90% on a clinical case.', xp: 30, target: 1, metric: 'score90' },
  ]
  const todayPuzzle = input.puzzleDates.includes(day.key)
  if (todayPuzzle) {
    dailyPool.push({
      id: 'daily-case',
      period: 'daily',
      description: "Solve today's Daily Case.",
      xp: 20,
      target: 1,
      metric: 'daily_solved',
    })
  }
  if (specialty) {
    dailyPool.push({
      id: `specialty-${specialty.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      period: 'daily',
      description: `Complete a case in ${specialty}.`,
      xp: 20,
      target: 1,
      metric: 'specialty_case',
      specialty,
    })
  }

  const weeklyPool: MissionTemplate[] = [
    { id: 'three-diagnoses', period: 'weekly', description: 'Correctly diagnose three patients.', xp: 40, target: 3, metric: 'correct' },
    { id: 'three-specialties', period: 'weekly', description: 'Complete cases in three specialties.', xp: 30, target: 3, metric: 'specialties' },
    { id: 'earn-xp', period: 'weekly', description: 'Earn 200 XP from cases and Daily Cases.', xp: 30, target: 200, metric: 'xp' },
  ]
  const fresh = notCompletedBefore(input.facts, week.start)
  if (fresh > 0) {
    const target = Math.min(5, fresh)
    weeklyPool.push({
      id: 'unique-cases',
      period: 'weekly',
      description: target === 1 ? 'Complete 1 new case.' : `Complete ${target} new cases.`,
      xp: 10 * target,
      target,
      metric: 'unique_cases',
    })
  }
  if (input.hasHardCases) {
    weeklyPool.push({
      id: 'hard-cases',
      period: 'weekly',
      description: 'Complete two hard cases.',
      xp: 40,
      target: 2,
      metric: 'hard_cases',
    })
  }
  const weekPuzzles = input.puzzleDates.filter((date) => date >= utcDateKey(week.start) && date < utcDateKey(week.end))
  if (weekPuzzles.length > 0) {
    const target = Math.min(5, weekPuzzles.length)
    weeklyPool.push({
      id: 'daily-solves',
      period: 'weekly',
      description: target === 1 ? 'Solve 1 Daily Case.' : `Solve ${target} Daily Cases.`,
      xp: 10 * target,
      target,
      metric: 'daily_solved',
    })
  }
  const improvable = improvableCases(input.facts, week.start)
  if (improvable > 0) {
    const target = Math.min(2, improvable)
    weeklyPool.push({
      id: 'personal-bests',
      period: 'weekly',
      description: target === 1 ? 'Improve a personal best.' : 'Improve two personal bests.',
      xp: 30,
      target,
      metric: 'personal_bests',
    })
  }

  const blocked = new Set(input.disabledIds ?? [])
  const daily = chooseMissions(
    dailyPool.filter((mission) => !blocked.has(mission.id)),
    `${input.userId}:${day.key}`,
    3
  )
  const weekly = chooseMissions(
    weeklyPool.filter((mission) => !blocked.has(mission.id)),
    `${input.userId}:${week.key}`,
    3
  )
  return [...daily, ...weekly]
}

/** Stable mission templates an admin can turn off. Dynamic specialty missions use these ids as a prefix only when listed here. */
export function missionTemplateIndex(): { id: string; period: MissionPeriod; description: string; xp: number }[] {
  return [
    { id: 'one-case', period: 'daily', description: 'Complete one clinical case.', xp: 15 },
    { id: 'two-cases', period: 'daily', description: 'Complete two clinical cases.', xp: 25 },
    { id: 'one-diagnosis', period: 'daily', description: 'Correctly diagnose one patient.', xp: 20 },
    { id: 'score-80', period: 'daily', description: 'Earn at least 80% on a clinical case.', xp: 20 },
    { id: 'score-90', period: 'daily', description: 'Earn at least 90% on a clinical case.', xp: 30 },
    { id: 'daily-case', period: 'daily', description: "Solve today's Daily Case.", xp: 20 },
    { id: 'three-diagnoses', period: 'weekly', description: 'Correctly diagnose three patients.', xp: 40 },
    { id: 'three-specialties', period: 'weekly', description: 'Complete cases in three specialties.', xp: 30 },
    { id: 'earn-xp', period: 'weekly', description: 'Earn 200 XP from cases and Daily Cases.', xp: 30 },
    { id: 'unique-cases', period: 'weekly', description: 'Complete new cases.', xp: 10 },
    { id: 'hard-cases', period: 'weekly', description: 'Complete two hard cases.', xp: 40 },
    { id: 'daily-solves', period: 'weekly', description: 'Solve Daily Cases.', xp: 10 },
    { id: 'personal-bests', period: 'weekly', description: 'Improve a personal best.', xp: 30 },
  ]
}

export function missionBoard(input: {
  userId: string
  now: Date
  facts: EngagementFacts
  puzzleDates: string[]
  hasHardCases: boolean
  disabledIds?: readonly string[]
}): MissionProgress[] {
  return assignMissions(input).map((template) => {
    const window = windowFor(template.period, input.now)
    const progress = Math.min(template.target, measureMission(template, input.facts, input.now))
    return {
      ...template,
      progress,
      complete: progress >= template.target,
      activityKey: missionActivityKey(template.period, window.key, template.id),
      resetsAt: window.end.toISOString(),
    }
  })
}
