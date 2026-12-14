import type { AttemptFact, DailyFact, EngagementFacts, XpFact } from '@/lib/engagementFacts'
import { calendarStreak } from '@/lib/streaks'
import { practiceProgress, RANKS } from '@/lib/xp'
import { utcDateKey } from '@/lib/calendar'

export type AchievementCategory = 'cases' | 'diagnosis' | 'streak' | 'specialty' | 'progression' | 'daily'

export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary'

export type AchievementStatus = {
  id: string
  title: string
  description: string
  category: AchievementCategory
  rarity: AchievementRarity
  icon: string
  progress: number
  target: number
  unlockedAt: Date | null
}

type Definition = Omit<AchievementStatus, 'progress' | 'unlockedAt'> & {
  progress: (facts: EngagementFacts, level: number) => number
  unlockedAt: (facts: EngagementFacts, level: number) => Date | null
}

const SPECIALTY_BADGES: Record<string, { title: string; icon: string }> = {
  'Allergy & Immunology': { title: 'Immune Insight', icon: 'shield' },
  Cardiology: { title: 'Heart Hero', icon: 'heart' },
  Dermatology: { title: 'Skin Scholar', icon: 'spark' },
  'Emergency Medicine': { title: 'Rapid Response', icon: 'siren' },
  Endocrinology: { title: 'Hormone Hunter', icon: 'activity' },
  'Family Medicine': { title: 'Continuity Clinician', icon: 'users' },
  'General Surgery': { title: 'Steady Hands', icon: 'scalpel' },
  Gastroenterology: { title: 'Gut Instinct', icon: 'stethoscope' },
  Geriatrics: { title: 'Elder Care', icon: 'hand' },
  Hematology: { title: 'Blood Scholar', icon: 'droplet' },
  'Infectious Disease': { title: 'Outbreak Ready', icon: 'bug' },
  'Internal Medicine': { title: 'Broad Clinician', icon: 'stethoscope' },
  Neurology: { title: 'Brainiac', icon: 'brain' },
  Nephrology: { title: 'Kidney Keeper', icon: 'droplet' },
  'Obstetrics & Gynecology (OB/GYN)': { title: 'New Life', icon: 'heart' },
  'Orthopaedic Surgery': { title: 'Bone Specialist', icon: 'bone' },
  Pediatrics: { title: 'Young Patients', icon: 'users' },
  Psychiatry: { title: 'Mindful Clinician', icon: 'brain' },
  Rheumatology: { title: 'Joint Scholar', icon: 'bone' },
  Urology: { title: 'Flow Specialist', icon: 'droplet' },
}

export function specialtySlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function earliestByScenario(attempts: AttemptFact[]): Map<string, AttemptFact[]> {
  const grouped = new Map<string, AttemptFact[]>()
  for (const attempt of attempts) {
    const list = grouped.get(attempt.scenarioId) ?? []
    list.push(attempt)
    grouped.set(attempt.scenarioId, list)
  }
  for (const list of grouped.values()) list.sort((a, b) => a.at.getTime() - b.at.getTime())
  return grouped
}

function firstCompletions(attempts: AttemptFact[]): AttemptFact[] {
  return [...earliestByScenario(attempts).values()]
    .map((list) => list[0])
    .sort((a, b) => a.at.getTime() - b.at.getTime())
}

function nthDate(dates: Date[], count: number): Date | null {
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime())
  return sorted[count - 1] ?? null
}

function countWhere(attempts: AttemptFact[], predicate: (attempt: AttemptFact) => boolean): AttemptFact[] {
  const grouped = earliestByScenario(attempts)
  const matched: AttemptFact[] = []
  for (const list of grouped.values()) {
    const hit = list.find(predicate)
    if (hit) matched.push(hit)
  }
  return matched.sort((a, b) => a.at.getTime() - b.at.getTime())
}

function activityDates(facts: EngagementFacts): string[] {
  const caseDates = facts.practiceDates ?? facts.attempts.map((attempt) => utcDateKey(attempt.at))
  return [...caseDates, ...facts.dailies.map((row) => row.puzzleDate)]
}

function firstStreakDate(dates: string[], length: number): Date | null {
  const unique = [...new Set(dates)].sort()
  let run = 0
  for (let index = 0; index < unique.length; index += 1) {
    if (index === 0 || unique[index] === nextDay(unique[index - 1])) run += 1
    else run = 1
    if (run >= length) {
      const [year, month, day] = unique[index].split('-').map(Number)
      return new Date(Date.UTC(year, month - 1, day, 12))
    }
  }
  return null
}

function nextDay(key: string): string {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10)
}

function levelUnlock(xp: XpFact[], level: number): Date | null {
  const rank = RANKS.find((item) => item.level === level)
  if (!rank) return null
  const sorted = [...xp].sort((a, b) => a.earnedAt.getTime() - b.earnedAt.getTime())
  let total = 0
  for (const award of sorted) {
    total += award.amount
    if (total >= rank.minXp) return award.earnedAt
  }
  return null
}

function caseDefinition(
  id: string,
  title: string,
  description: string,
  rarity: AchievementRarity,
  icon: string,
  target: number
): Definition {
  return {
    id,
    title,
    description,
    category: 'cases',
    rarity,
    icon,
    target,
    progress: (facts) => Math.min(target, firstCompletions(facts.attempts).length),
    unlockedAt: (facts) => nthDate(firstCompletions(facts.attempts).map((attempt) => attempt.at), target),
  }
}

function diagnosisDefinition(
  id: string,
  title: string,
  description: string,
  rarity: AchievementRarity,
  icon: string,
  target: number,
  predicate: (attempt: AttemptFact) => boolean
): Definition {
  return {
    id,
    title,
    description,
    category: 'diagnosis',
    rarity,
    icon,
    target,
    progress: (facts) => Math.min(target, countWhere(facts.attempts, predicate).length),
    unlockedAt: (facts) => nthDate(countWhere(facts.attempts, predicate).map((attempt) => attempt.at), target),
  }
}

const STATIC_DEFINITIONS: Definition[] = [
  caseDefinition('first-patient', 'First Patient', 'Complete your first clinical case.', 'common', 'stethoscope', 1),
  caseDefinition('getting-started', 'Getting Started', 'Complete 5 unique clinical cases.', 'common', 'flag', 5),
  caseDefinition('clinical-explorer', 'Clinical Explorer', 'Complete 10 unique clinical cases.', 'rare', 'search', 10),
  caseDefinition('experienced-clinician', 'Experienced Clinician', 'Complete 25 unique clinical cases.', 'rare', 'award', 25),
  caseDefinition('case-master', 'Case Master', 'Complete 50 unique clinical cases.', 'epic', 'trophy', 50),
  caseDefinition('centurion', 'Centurion', 'Complete 100 unique clinical cases.', 'legendary', 'trophy', 100),
  diagnosisDefinition('first-diagnosis', 'First Diagnosis', 'Make your first correct diagnosis.', 'common', 'search', 1, (attempt) => attempt.correct),
  diagnosisDefinition('clinical-detective', 'Clinical Detective', 'Make 10 correct diagnoses in unique cases.', 'rare', 'search', 10, (attempt) => attempt.correct),
  diagnosisDefinition('precision', 'Precision', 'Earn a perfect clinical case score.', 'rare', 'star', 1, (attempt) => attempt.perfect),
  diagnosisDefinition('diagnostic-expert', 'Diagnostic Expert', 'Make 50 correct diagnoses in unique cases.', 'epic', 'award', 50, (attempt) => attempt.correct),
  diagnosisDefinition('perfectionist', 'Perfectionist', 'Achieve perfect scores on 10 unique cases.', 'epic', 'star', 10, (attempt) => attempt.perfect),
  diagnosisDefinition(
    'advanced-thinker',
    'Advanced Thinker',
    'Complete 10 hard cases with a correct diagnosis.',
    'epic',
    'brain',
    10,
    (attempt) => attempt.correct && attempt.difficulty === 'Advanced'
  ),
  streakDefinition('consistent-learner', 'Consistent Learner', 'Maintain a 3-day streak.', 'common', 'flame', 3),
  streakDefinition('on-fire', 'On Fire', 'Maintain a 7-day streak.', 'rare', 'flame', 7),
  streakDefinition('dedicated-clinician', 'Dedicated Clinician', 'Maintain a 30-day streak.', 'epic', 'flame', 30),
  streakDefinition('unstoppable', 'Unstoppable', 'Maintain a 100-day streak.', 'legendary', 'flame', 100),
  streakDefinition('year-of-medicine', 'Year of Medicine', 'Maintain a 365-day streak.', 'legendary', 'calendar', 365),
  levelDefinition('rising-clinician', 'Rising Clinician', 'Reach Level 5.', 'rare', 'award', 5),
  levelDefinition('master-diagnostician', 'Master Diagnostician', 'Reach Level 10.', 'epic', 'trophy', 10),
  levelDefinition('medcess-legend', 'Medcess Legend', 'Reach Level 15.', 'legendary', 'trophy', 15),
  dailyDefinition('daily-detective', 'Daily Detective', 'Correctly solve your first Daily Case.', 'common', 'calendar', 1, () => true),
  dailyDefinition('sharp-instincts', 'Sharp Instincts', 'Solve a Daily Case on the first guess.', 'rare', 'spark', 1, (row) => row.guessCount === 1),
  dailyDefinition('daily-expert', 'Daily Expert', 'Correctly solve 25 Daily Cases.', 'epic', 'calendar', 25, () => true),
  dailyDefinition('daily-master', 'Daily Master', 'Correctly solve 100 Daily Cases.', 'legendary', 'trophy', 100, () => true),
]

function streakDefinition(id: string, title: string, description: string, rarity: AchievementRarity, icon: string, target: number): Definition {
  return {
    id,
    title,
    description,
    category: 'streak',
    rarity,
    icon,
    target,
    progress: (facts) => {
      const longest = calendarStreak(activityDates(facts), '2099-01-01').longest
      return Math.min(target, longest)
    },
    unlockedAt: (facts) => firstStreakDate(activityDates(facts), target),
  }
}

function levelDefinition(id: string, title: string, description: string, rarity: AchievementRarity, icon: string, target: number): Definition {
  return {
    id,
    title,
    description,
    category: 'progression',
    rarity,
    icon,
    target,
    progress: (_facts, level) => Math.min(target, level),
    unlockedAt: (facts, level) => (level >= target ? levelUnlock(facts.xp, target) : null),
  }
}

function solvedDailies(dailies: DailyFact[], predicate: (row: DailyFact) => boolean): DailyFact[] {
  return dailies.filter((row) => row.status === 'solved' && predicate(row)).sort((a, b) => (a.puzzleDate < b.puzzleDate ? -1 : 1))
}

function dailyDefinition(
  id: string,
  title: string,
  description: string,
  rarity: AchievementRarity,
  icon: string,
  target: number,
  predicate: (row: DailyFact) => boolean
): Definition {
  return {
    id,
    title,
    description,
    category: 'daily',
    rarity,
    icon,
    target,
    progress: (facts) => Math.min(target, solvedDailies(facts.dailies, predicate).length),
    unlockedAt: (facts) => {
      const row = solvedDailies(facts.dailies, predicate)[target - 1]
      if (!row) return null
      const [year, month, day] = row.puzzleDate.split('-').map(Number)
      return new Date(Date.UTC(year, month - 1, day, 12))
    },
  }
}

function specialtyDefinitions(facts: EngagementFacts): Definition[] {
  return facts.specialties
    .filter((specialty) => specialty.total > 0)
    .map((specialty) => {
      const badge = SPECIALTY_BADGES[specialty.name] ?? { title: `${specialty.name} Specialist`, icon: 'stethoscope' }
      const completed = new Set(
        facts.attempts.filter((attempt) => attempt.specialty === specialty.name).map((attempt) => attempt.scenarioId)
      ).size
      return {
        id: `specialty:${specialtySlug(specialty.name)}`,
        title: badge.title,
        description: `Complete every ${specialty.name} case.`,
        category: 'specialty' as const,
        rarity: 'epic' as const,
        icon: badge.icon,
        target: specialty.total,
        progress: () => Math.min(specialty.total, completed),
        unlockedAt: () => {
          if (completed < specialty.total) return null
          const times = facts.attempts.filter((attempt) => attempt.specialty === specialty.name).map((attempt) => attempt.at.getTime())
          if (times.length === 0) return null
          return new Date(Math.max(...times))
        },
      }
    })
}

export function currentLevel(xp: XpFact[]): number {
  const total = xp.reduce((sum, award) => sum + award.amount, 0)
  return practiceProgress(total).level
}

/** Every achievement, locked or unlocked, from verified activity. Specialty badges follow the case library. */
export function evaluateAchievements(
  facts: EngagementFacts,
  options?: { disabledIds?: readonly string[] }
): AchievementStatus[] {
  const disabled = new Set(options?.disabledIds ?? [])
  const level = currentLevel(facts.xp)
  return [...STATIC_DEFINITIONS, ...specialtyDefinitions(facts)].flatMap((definition) => {
    const progress = definition.progress(facts, level)
    const unlockedAt = progress >= definition.target ? definition.unlockedAt(facts, level) : null
    if (disabled.has(definition.id) && !unlockedAt) return []
    return [{
      id: definition.id,
      title: definition.title,
      description: definition.description,
      category: definition.category,
      rarity: definition.rarity,
      icon: definition.icon,
      progress,
      target: definition.target,
      unlockedAt,
    }]
  })
}
