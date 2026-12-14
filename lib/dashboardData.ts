import { DAILY_PUZZLES, getPuzzleByDate } from '@/data/dailyCases'
import { scenarios } from '@/data/scenarios'
import { utcDateKey } from '@/lib/calendar'
import { normalizeClinicalScore } from '@/lib/clinicalScale'
import { buildDailyShareText, shareSquares } from '@/lib/dailyShare'
import { parseGuesses } from '@/lib/dailyCase/store'
import { DAILY_GUESS_LIMIT } from '@/lib/dailyCase/types'
import { pickLearningCases, type LearningCase } from '@/lib/recommendCase'
import { getScenarioSummariesForUser } from '@/lib/scenarioMastery'
import { calendarStreak } from '@/lib/streaks'
import { dailyCaseXp, maxListedCaseXp } from '@/lib/xp'
import { getPracticeSnapshot } from '@/lib/xpLedger'
import { diagnosisCorrectFromRubric } from '@/lib/xpPlan'
import { prisma } from '@/lib/prisma'

const CASE_CARDS: LearningCase[] = scenarios.map((scenario) => ({
  id: scenario.id,
  title: scenario.title,
  specialty: scenario.specialty,
  difficulty: scenario.difficulty,
  estimatedMinutes: scenario.estimatedMinutes,
  chiefComplaint: scenario.patientPersona.chiefComplaint,
  age: scenario.patientPersona.age,
}))

export type DashboardActivity = {
  id: string
  label: string
  amount: number
  when: string
}

export type DashboardData = {
  name: string
  username: string
  email: string
  image: string | null
  avatarId: string
  subscribed: boolean
  vocabCount: number
  level: number
  rank: string
  lifetimeXp: number
  xpToNext: number
  maxed: boolean
  streakCurrent: number
  streakLongest: number
  streakNote: string
  casesCompleted: number
  correctDiagnoses: number
  averageScore: number | null
  averageScaled: boolean
  accuracy: number | null
  achievements: number
  weeklyCount: number
  weeklyGoal: number
  resume: LearningCase | null
  recommended: (LearningCase & { potentialXp: number }) | null
  daily: {
    available: boolean
    caseNumber: number | null
    status: string
    potentialXp: number
    earnedXp: number
    streak: number
    longest: number
    shareText: string | null
    summary: string | null
  }
  recent: DashboardActivity[]
  specialties: { name: string; completed: number; total: number }[]
  recentCases: { id: string; title: string; label: string; detail: string }[]
}

function activityLabel(source: string, refId: string | null): string {
  const title = refId ? scenarios.find((scenario) => scenario.id === refId)?.title : null
  if (source === 'case_first' && title) return `Completed ${title}`
  if (source === 'case_diagnosis' && title) return `Correct diagnosis · ${title}`
  if (source === 'case_perfect' && title) return `Perfect score · ${title}`
  if (source === 'case_difficulty' && title) return `Difficulty bonus · ${title}`
  if (source === 'day_first') return 'First case of the day'
  if (source === 'daily_case') return 'Daily Case solved'
  if (source === 'mission') return 'Mission complete'
  if (title) return `Completed ${title}`
  return 'XP earned'
}

function utcLabel(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export async function loadDashboard(userId: string): Promise<DashboardData | null> {
  const today = utcDateKey()
  const practice = await getPracticeSnapshot(userId)
  const scenarioIds = scenarios.map((scenario) => scenario.id)

  const [user, attempts, dailies, progressRows, awards, summaries, todayAttempt, todayDailyXp] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: { _count: { select: { vocab: true } } },
    }),
    prisma.scenarioAttempt.findMany({
      where: { userId, status: 'completed' },
      select: { scenarioId: true, score: true, rubric: true, updatedAt: true },
    }),
    prisma.dailyCaseAttempt.findMany({
      where: { ownerKey: userId, status: { in: ['solved', 'failed', 'gave_up'] } },
      select: { puzzleDate: true, status: true },
    }),
    prisma.scenarioProgress.findMany({
      where: { userId, status: 'in_progress' },
      select: { scenarioId: true, updatedAt: true },
    }),
    prisma.xpAward.findMany({
      where: { userId },
      orderBy: { awardedAt: 'desc' },
      take: 8,
      select: { id: true, source: true, refId: true, amount: true, awardedAt: true, activityKey: true },
    }),
    getScenarioSummariesForUser(userId, scenarioIds),
    prisma.dailyCaseAttempt.findUnique({
      where: { ownerKey_puzzleDate: { ownerKey: userId, puzzleDate: today } },
    }),
    prisma.xpAward.findMany({
      where: { userId, activityKey: { startsWith: `daily:${today}` } },
      select: { amount: true },
    }),
  ])

  if (!user) return null

  const completedIds = new Set(attempts.map((attempt) => attempt.scenarioId))
  const correctIds = new Set(
    attempts.filter((attempt) => diagnosisCorrectFromRubric(attempt.rubric)).map((attempt) => attempt.scenarioId)
  )
  const best = new Map<string, { points: number; outOf: 200 | null }>()
  for (const attempt of attempts) {
    const normalized = normalizeClinicalScore(attempt.score, attempt.rubric)
    if (!normalized) continue
    const previous = best.get(attempt.scenarioId)
    if (!previous || normalized.points > previous.points) best.set(attempt.scenarioId, normalized)
  }
  const bestValues = [...best.values()]
  const averageScore = bestValues.length
    ? bestValues.reduce((sum, value) => sum + value.points, 0) / bestValues.length
    : null

  const general = calendarStreak(
    [...attempts.map((attempt) => utcDateKey(attempt.updatedAt)), ...dailies.map((row) => row.puzzleDate)],
    today
  )
  const dailyStreak = calendarStreak(
    dailies.map((row) => row.puzzleDate),
    today
  )
  const streakNote =
    general.current === 0
      ? 'Complete a case or today’s Daily Case to start a streak.'
      : general.lastDate === today
        ? 'You practiced today.'
        : 'A case today keeps this streak going.'

  const picked = pickLearningCases({
    cases: CASE_CARDS,
    completedIds,
    inProgress: progressRows.map((row) => ({ id: row.scenarioId, updatedAt: row.updatedAt.getTime() })),
    bestPoints: new Map([...best.entries()].map(([id, value]) => [id, value.points])),
  })

  const puzzle = getPuzzleByDate(today)
  const caseNumber = puzzle ? DAILY_PUZZLES.findIndex((item) => item.date === today) + 1 : null
  const status = todayAttempt?.status ?? 'not_started'
  const guesses = todayAttempt ? parseGuesses(todayAttempt.guesses) : []
  const finished = status === 'solved' || status === 'failed' || status === 'gave_up'
  const shareText =
    puzzle && finished
      ? buildDailyShareText({
          caseNumber,
          solved: status === 'solved',
          guessCount: guesses.length,
          maxGuesses: DAILY_GUESS_LIMIT,
          squares: shareSquares(guesses, puzzle.diagnosisId),
          streak: dailyStreak.current,
        })
      : null

  const specialtyNames = [...new Set(scenarios.map((scenario) => scenario.specialty))]
  const recentCases = scenarios
    .map((scenario) => {
      const summary = summaries.get(scenario.id)
      if (!summary || summary.displayStatus === 'not_started') return null
      const detail =
        summary.bestScore == null ? '' : summary.bestOutOf === 200 ? `Best ${summary.bestScore}/200` : `Best ${summary.bestScore}`
      return {
        id: scenario.id,
        title: scenario.title,
        label: summary.displayStatus === 'completed' ? 'Completed' : 'In progress',
        detail,
        rank: summary.displayStatus === 'in_progress' ? 0 : 1,
      }
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title))
    .slice(0, 8)
    .map((row) => ({ id: row.id, title: row.title, label: row.label, detail: row.detail }))

  return {
    name: user.name?.trim() || user.username,
    username: user.username,
    email: user.email,
    image: user.image,
    avatarId: user.avatarId,
    subscribed: user.subscribed,
    vocabCount: user._count.vocab,
    level: practice.level,
    rank: practice.rank,
    lifetimeXp: practice.lifetimeXp,
    xpToNext: practice.xpToNext,
    maxed: practice.maxed,
    streakCurrent: general.current,
    streakLongest: general.longest,
    streakNote,
    casesCompleted: completedIds.size,
    correctDiagnoses: correctIds.size,
    averageScore,
    averageScaled: bestValues.length > 0 && bestValues.every((value) => value.outOf === 200),
    accuracy: completedIds.size === 0 ? null : correctIds.size / completedIds.size,
    achievements: 0,
    weeklyCount: practice.weeklyCount,
    weeklyGoal: practice.weeklyGoal,
    resume: picked.resume,
    recommended: picked.recommended
      ? { ...picked.recommended, potentialXp: maxListedCaseXp(picked.recommended.difficulty) }
      : null,
    daily: {
      available: Boolean(puzzle),
      caseNumber,
      status,
      potentialXp: status === 'solved' || status === 'failed' || status === 'gave_up' ? 0 : dailyCaseXp(true),
      earnedXp: todayDailyXp.reduce((sum, row) => sum + row.amount, 0),
      streak: dailyStreak.current,
      longest: dailyStreak.longest,
      shareText,
      summary:
        status === 'solved'
          ? `Solved in ${guesses.length}/${DAILY_GUESS_LIMIT} guesses`
          : finished
            ? `Not solved · ${guesses.length}/${DAILY_GUESS_LIMIT} guesses`
            : null,
    },
    recent: awards.map((award) => ({
      id: award.id,
      label: activityLabel(award.source, award.refId),
      amount: award.amount,
      when: utcLabel(award.awardedAt),
    })),
    specialties: specialtyNames.map((name) => {
      const group = scenarios.filter((scenario) => scenario.specialty === name)
      return {
        name,
        completed: group.filter((scenario) => completedIds.has(scenario.id)).length,
        total: group.length,
      }
    }),
    recentCases,
  }
}
