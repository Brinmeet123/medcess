import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { evaluateAchievements } from '../lib/achievements'
import { summarizeDailyCases } from '../lib/dailyStats'
import type { EngagementFacts } from '../lib/engagementFacts'
import { masteryStars } from '../lib/mastery'
import { assignMissions, measureMission, missionActivityKey } from '../lib/missions'
import { activityCalendar, streakMilestone } from '../lib/streaks'
import { weeklyActivityId } from '../lib/xp'

const at = (iso: string) => new Date(`${iso}T12:00:00.000Z`)

function facts(partial: Partial<EngagementFacts> = {}): EngagementFacts {
  return {
    attempts: [],
    dailies: [],
    xp: [],
    specialties: [],
    ...partial,
  }
}

describe('specialty mastery', () => {
  it('awards stars from completion share and average score', () => {
    assert.equal(masteryStars(0, 5, null), 0)
    assert.equal(masteryStars(1, 6, 200), 0)
    assert.equal(masteryStars(1, 5, null), 1)
    assert.equal(masteryStars(2, 5, 100), 2)
    assert.equal(masteryStars(3, 5, 139), 2)
    assert.equal(masteryStars(3, 5, 140), 3)
    assert.equal(masteryStars(4, 5, 160), 4)
    assert.equal(masteryStars(5, 5, 179), 4)
    assert.equal(masteryStars(5, 5, 180), 5)
  })
})

describe('streak calendar', () => {
  it('marks the last seven UTC days and celebrates an exact milestone', () => {
    const calendar = activityCalendar(['2026-12-16', '2026-12-14'], '2026-12-16')
    assert.equal(calendar.length, 7)
    assert.equal(calendar[6].date, '2026-12-16')
    assert.equal(calendar[6].active, true)
    assert.equal(calendar[4].active, true)
    assert.equal(calendar[5].active, false)
    assert.equal(streakMilestone(7), 7)
    assert.equal(streakMilestone(8), null)
    assert.equal(streakMilestone(14), 14)
  })
})

describe('achievements', () => {
  it('unlocks verified milestones once and dates them from the activity', () => {
    const record = facts({
      attempts: [
        {
          scenarioId: 'chest',
          specialty: 'Cardiology',
          difficulty: 'Advanced',
          at: at('2026-01-02'),
          points: 200,
          correct: true,
          perfect: true,
        },
      ],
      dailies: [{ puzzleDate: '2026-01-03', status: 'solved', guessCount: 1 }],
      xp: [{ activityKey: 'case:chest:first', amount: 200, source: 'case_first', earnedAt: at('2026-01-02') }],
      specialties: [
        { name: 'Cardiology', total: 1 },
        { name: 'Neurology', total: 2 },
      ],
    })
    const first = evaluateAchievements(record)
    const second = evaluateAchievements(record)
    const byId = new Map(first.map((item) => [item.id, item]))
    assert.equal(byId.get('first-patient')?.unlockedAt?.toISOString(), at('2026-01-02').toISOString())
    assert.equal(byId.get('first-diagnosis')?.unlockedAt?.toISOString(), at('2026-01-02').toISOString())
    assert.ok(byId.get('precision')?.unlockedAt)
    assert.ok(byId.get('daily-detective')?.unlockedAt)
    assert.ok(byId.get('sharp-instincts')?.unlockedAt)
    assert.ok(byId.get('specialty:cardiology')?.unlockedAt)
    assert.equal(byId.get('specialty:neurology')?.unlockedAt, null)
    assert.equal(byId.get('specialty:neurology')?.progress, 0)
    assert.equal(byId.get('rising-clinician')?.unlockedAt, null)
    assert.equal(byId.get('consistent-learner')?.unlockedAt, null)
    assert.deepEqual(
      first.filter((item) => item.unlockedAt).map((item) => item.id),
      second.filter((item) => item.unlockedAt).map((item) => item.id)
    )
  })

  it('dates a three-day streak on the day it is reached', () => {
    const record = facts({
      dailies: [
        { puzzleDate: '2026-03-01', status: 'failed', guessCount: 5 },
        { puzzleDate: '2026-03-02', status: 'solved', guessCount: 2 },
        { puzzleDate: '2026-03-03', status: 'gave_up', guessCount: 3 },
      ],
    })
    const streak = evaluateAchievements(record).find((item) => item.id === 'consistent-learner')
    assert.equal(streak?.progress, 3)
    assert.equal(streak?.unlockedAt?.toISOString().slice(0, 10), '2026-03-03')
  })
})

describe('missions', () => {
  it('keeps the same board for a user and day', () => {
    const now = new Date('2026-12-16T15:00:00.000Z')
    const record = facts({
      specialties: [
        { name: 'Cardiology', total: 4 },
        { name: 'Neurology', total: 4 },
      ],
    })
    const first = assignMissions({ userId: 'user-a', now, facts: record, puzzleDates: ['2026-12-16'], hasHardCases: true })
    const second = assignMissions({ userId: 'user-a', now, facts: record, puzzleDates: ['2026-12-16'], hasHardCases: true })
    assert.deepEqual(first.map((mission) => mission.id), second.map((mission) => mission.id))
    assert.equal(first.filter((mission) => mission.period === 'daily').length, 3)
    assert.equal(first.filter((mission) => mission.period === 'weekly').length, 3)
    const dailyIds = first.filter((mission) => mission.period === 'daily').map((mission) => mission.id)
    assert.equal(dailyIds.includes('one-case') && dailyIds.includes('two-cases'), false)
    assert.equal(dailyIds.includes('score-80') && dailyIds.includes('score-90'), false)
  })

  it('does not assign new-case missions after the library is finished', () => {
    const now = new Date('2026-12-16T15:00:00.000Z')
    const record = facts({
      attempts: [
        {
          scenarioId: 'only',
          specialty: 'Cardiology',
          difficulty: 'Beginner',
          at: at('2026-12-01'),
          points: 200,
          correct: true,
          perfect: true,
        },
      ],
      specialties: [{ name: 'Cardiology', total: 1 }],
    })
    const board = assignMissions({ userId: 'user-b', now, facts: record, puzzleDates: ['2026-12-16'], hasHardCases: false })
    assert.equal(board.some((mission) => mission.metric === 'unique_cases'), false)
    assert.equal(board.some((mission) => mission.metric === 'personal_bests'), false)
    assert.equal(board.some((mission) => mission.description.toLowerCase().includes('guided')), false)
  })

  it('counts a case finished today and ignores mission keys in the weekly goal', () => {
    const now = new Date('2026-12-16T15:00:00.000Z')
    const record = facts({
      attempts: [
        {
          scenarioId: 'today',
          specialty: 'Cardiology',
          difficulty: 'Beginner',
          at: now,
          points: 180,
          correct: true,
          perfect: false,
        },
      ],
    })
    const template = {
      id: 'one-case',
      period: 'daily' as const,
      description: 'Complete one clinical case.',
      xp: 15,
      target: 1,
      metric: 'cases' as const,
    }
    assert.equal(measureMission(template, record, now), 1)
    assert.equal(weeklyActivityId(missionActivityKey('daily', '2026-12-16', 'one-case')), null)
  })
})

describe('daily case statistics', () => {
  it('counts solved guesses without treating a miss as a win', () => {
    const stats = summarizeDailyCases([
      { puzzleDate: '2026-12-01', status: 'solved', guessCount: 1 },
      { puzzleDate: '2026-12-02', status: 'solved', guessCount: 3 },
      { puzzleDate: '2026-12-03', status: 'failed', guessCount: 5 },
      { puzzleDate: '2026-12-04', status: 'gave_up', guessCount: 2 },
    ])
    assert.equal(stats.attempted, 4)
    assert.equal(stats.solved, 2)
    assert.equal(stats.winPercent, 50)
    assert.deepEqual(stats.distribution, [1, 0, 1, 0, 0])
    assert.equal(stats.recent[0].puzzleDate, '2026-12-04')
  })
})
