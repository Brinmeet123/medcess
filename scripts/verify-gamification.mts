import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { utcWeekRange } from '../lib/calendar'
import { buildDailyShareText } from '../lib/dailyShare'
import { performanceStars } from '../lib/performanceStars'
import { pickLearningCases, type LearningCase } from '../lib/recommendCase'
import { calendarStreak } from '../lib/streaks'
import {
  countWeeklyActivities,
  difficultyBonusXp,
  fullCaseXp,
  guidedReasoningXp,
  practiceProgress,
} from '../lib/xp'
import { missingXpRows, type PlanAttempt } from '../lib/xpPlan'

const day = (iso: string) => new Date(`${iso}T12:00:00.000Z`)

function attempt(partial: Partial<PlanAttempt> & Pick<PlanAttempt, 'scenarioId' | 'updatedAt'>): PlanAttempt {
  return {
    score: 30,
    rubric: {
      scale: 200,
      patientInterview: 0,
      diagnosticTesting: 0,
      clinicalReasoning: 0,
      finalDiagnosis: 30,
      total: 30,
      performanceLevel: 'Poor',
    },
    ...partial,
  }
}

describe('levels', () => {
  it('opens Level 2 at 250 XP and stops at Level 15', () => {
    assert.equal(practiceProgress(0).rank, 'Medical Explorer')
    assert.equal(practiceProgress(249).level, 1)
    assert.equal(practiceProgress(250).level, 2)
    assert.equal(practiceProgress(250).rank, 'Medical Student')
    assert.equal(practiceProgress(500).level, 3)
    assert.equal(practiceProgress(500).rank, 'Clinical Student')
    assert.equal(practiceProgress(100_000).level, 15)
    assert.equal(practiceProgress(100_000).maxed, true)
    assert.equal(practiceProgress(100_000).rank, 'Medcess Legend')
    assert.equal(fullCaseXp(200), 60)
  })
})

describe('stars', () => {
  it('uses the 60, 80, and 90 percent cuts', () => {
    assert.equal(performanceStars(59.9), 0)
    assert.equal(performanceStars(60), 1)
    assert.equal(performanceStars(79.9), 1)
    assert.equal(performanceStars(80), 2)
    assert.equal(performanceStars(89.9), 2)
    assert.equal(performanceStars(90), 3)
    assert.equal(performanceStars(100), 3)
  })
})

describe('streaks', () => {
  it('counts one day, keeps yesterday, and resets after a missed day without touching XP', () => {
    assert.deepEqual(calendarStreak([], '2026-12-12'), { current: 0, longest: 0, lastDate: null })
    assert.equal(calendarStreak(['2026-12-12', '2026-12-12'], '2026-12-12').current, 1)
    assert.equal(calendarStreak(['2026-12-11'], '2026-12-12').current, 1)
    const broken = calendarStreak(['2026-12-10'], '2026-12-12')
    assert.equal(broken.current, 0)
    assert.equal(broken.longest, 1)
    const run = calendarStreak(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'], '2026-12-05')
    assert.equal(run.current, 1)
    assert.equal(run.longest, 3)
    assert.equal(calendarStreak(['2026-12-11', '2026-12-12'], '2026-12-12').current, 2)
    assert.equal(calendarStreak(['2024-02-28', '2024-03-01'], '2024-03-01').current, 1)
    assert.equal(calendarStreak(['2024-02-28', '2024-02-29'], '2024-02-29').current, 2)
  })
})

describe('xp plan', () => {
  it('pays first completion, diagnosis, difficulty, and one daily-first bonus', () => {
    const rows = missingXpRows({
      attempts: [
        attempt({ scenarioId: 'hard-case', updatedAt: day('2026-12-12'), score: 200, rubric: {
          scale: 200,
          patientInterview: 60,
          diagnosticTesting: 60,
          clinicalReasoning: 50,
          finalDiagnosis: 30,
          total: 200,
          performanceLevel: 'Excellent',
        } }),
        attempt({ scenarioId: 'other', updatedAt: day('2026-12-12') }),
      ],
      dailySolved: [],
      existing: [],
      scenarios: [
        { id: 'hard-case', difficulty: 'Advanced' },
        { id: 'other', difficulty: 'Beginner' },
      ],
    })
    const hard = rows.filter((row) => row.refId === 'hard-case')
    assert.deepEqual(hard.map((row) => row.amount), [60])
    assert.equal(rows.filter((row) => row.source === 'day_first').length, 0)
    assert.equal(difficultyBonusXp('Beginner'), 0)
    assert.equal(difficultyBonusXp('Intermediate'), 25)
    assert.equal(guidedReasoningXp(3), 15)
    assert.equal(guidedReasoningXp(0), 0)
    assert.ok(rows.every((row) => row.amount > 0))
    assert.ok(rows.every((row) => !row.activityKey.includes('reason')))
  })

  it('tops a legacy grant up to 50 and does not pay those keys again', () => {
    const first = missingXpRows({
      attempts: [attempt({ scenarioId: 'demo', updatedAt: day('2026-12-08') })],
      dailySolved: [{ puzzleDate: '2026-12-08', finishedAt: day('2026-12-08') }],
      existing: [{ activityKey: 'case:demo', amount: 40 }],
      scenarios: [{ id: 'demo', difficulty: 'Intermediate' }],
    })
    assert.equal(first.some((row) => row.refId === 'demo'), false)
    assert.equal(first.some((row) => row.source === 'daily_case'), false)
    assert.equal(first.length, 0)

    const again = missingXpRows({
      attempts: [attempt({ scenarioId: 'demo', updatedAt: day('2026-12-08') })],
      dailySolved: [{ puzzleDate: '2026-12-08', finishedAt: day('2026-12-08') }],
      existing: [
        { activityKey: 'case:demo', amount: 40 },
        ...first.map((row) => ({ activityKey: row.activityKey, amount: row.amount })),
      ],
      scenarios: [{ id: 'demo', difficulty: 'Intermediate' }],
    })
    assert.deepEqual(again, [])
  })

  it('keeps a legacy grant that already reached 50 and tops a solved Daily Case from 20 to 50', () => {
    const rows = missingXpRows({
      attempts: [attempt({
        scenarioId: 'demo',
        updatedAt: day('2026-12-08'),
        rubric: { scale: 200, finalDiagnosis: 0, total: 10, performanceLevel: 'Poor' },
      })],
      dailySolved: [{ puzzleDate: '2026-12-09', finishedAt: day('2026-12-09') }],
      existing: [
        { activityKey: 'case:demo', amount: 60 },
        { activityKey: 'daily:2026-12-09:finish', amount: 10 },
        { activityKey: 'daily:2026-12-09:solve', amount: 10 },
      ],
      scenarios: [{ id: 'demo', difficulty: 'Beginner' }],
    })
    assert.equal(rows.some((row) => row.refId === 'demo'), false)
    assert.equal(rows.some((row) => row.source === 'daily_case'), false)
    assert.equal(rows.length, 0)
  })

  it('does not count bonus rows as extra weekly activities', () => {
    const range = utcWeekRange(new Date(Date.UTC(2026, 11, 11)))
    const count = countWeeklyActivities(
      [
        { activityKey: 'case:demo:first', earnedAt: day('2026-12-11') },
        { activityKey: 'case:demo:diagnosis', earnedAt: day('2026-12-11') },
        { activityKey: 'case:demo:perfect', earnedAt: day('2026-12-11') },
        { activityKey: 'day:2026-12-11:first-case', earnedAt: day('2026-12-11') },
        { activityKey: 'daily:2026-12-10:solve', earnedAt: day('2026-12-10') },
      ],
      range
    )
    assert.equal(count, 1)
  })
})

describe('sharing and recommendations', () => {
  it('shares the result without a diagnosis', () => {
    const text = buildDailyShareText({
      caseNumber: 42,
      solved: true,
      guessCount: 3,
      maxGuesses: 5,
      squares: ['miss', 'miss', 'hit'],
      streak: 7,
    })
    assert.match(text, /DAILY CASE #042/)
    assert.match(text, /Solved in 3\/5 guesses/)
    assert.match(text, /⬜⬜🟩/)
    assert.match(text, /https:\/\/medcess\.org/)
    assert.equal(text.toLowerCase().includes('stemi'), false)
    assert.equal(text.toLowerCase().includes('diagnosis'), false)
  })

  it('recommends an unexplored specialty and keeps an open case separate', () => {
    const cases: LearningCase[] = [
      { id: 'a', title: 'A', specialty: 'Cardiology', difficulty: 'Beginner', estimatedMinutes: 10, chiefComplaint: 'Chest pain', age: 54 },
      { id: 'b', title: 'B', specialty: 'Neurology', difficulty: 'Beginner', estimatedMinutes: 10, chiefComplaint: 'Headache', age: 30 },
      { id: 'c', title: 'C', specialty: 'Cardiology', difficulty: 'Advanced', estimatedMinutes: 15, chiefComplaint: 'Palpitations', age: 40 },
    ]
    const picked = pickLearningCases({
      cases,
      completedIds: new Set(['a']),
      inProgress: [{ id: 'c', updatedAt: 2 }],
      bestPoints: new Map([['a', 100]]),
    })
    assert.equal(picked.resume?.id, 'c')
    assert.equal(picked.recommended?.id, 'b')
  })
})
