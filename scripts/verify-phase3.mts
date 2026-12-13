import assert from 'node:assert/strict'
import test from 'node:test'
import { utcMonthRange } from '../lib/calendar.ts'
import {
  canViewProfile,
  challengeRewardXp,
  leaderboardPeriod,
  makeCode,
  pairIds,
  publicLabel,
  rankRows,
  validatePublicName,
  visibleChallengeStatus,
} from '../lib/community.ts'

test('public labels never fall back to an account name', () => {
  assert.equal(publicLabel({ username: 'brin', publicName: null }), '@brin')
  assert.equal(publicLabel({ username: 'brin', publicName: '  ' }), '@brin')
  assert.equal(publicLabel({ username: 'brin', publicName: 'North Clinic' }), 'North Clinic')
})

test('public names reject emails and blank values', () => {
  assert.equal(validatePublicName(''), null)
  assert.equal(validatePublicName('ada@school.edu'), null)
  assert.equal(validatePublicName('Ada'), 'Ada')
})

test('profile visibility stays private by default', () => {
  assert.equal(canViewProfile({ visibility: 'private', viewerId: 'b', ownerId: 'a', friends: true }), false)
  assert.equal(canViewProfile({ visibility: 'friends', viewerId: 'b', ownerId: 'a', friends: true }), true)
  assert.equal(canViewProfile({ visibility: 'friends', viewerId: 'b', ownerId: 'a', friends: false }), false)
  assert.equal(canViewProfile({ visibility: 'public', viewerId: null, ownerId: 'a', friends: false }), true)
  assert.equal(canViewProfile({ visibility: 'private', viewerId: 'a', ownerId: 'a', friends: false }), true)
})

test('tied scores rank by who reached the score first, then username', () => {
  const ranked = rankRows([
    { username: 'b', score: 50, reachedAt: 20 },
    { username: 'a', score: 50, reachedAt: 20 },
    { username: 'c', score: 50, reachedAt: 10 },
    { username: 'd', score: 10, reachedAt: 1 },
  ])
  assert.deepEqual(
    ranked.map((row) => [row.username, row.rank]),
    [
      ['c', 1],
      ['a', 2],
      ['b', 2],
      ['d', 4],
    ]
  )
})

test('weekly and monthly boards do not change lifetime ranges', () => {
  const now = new Date('2026-12-13T18:00:00.000Z')
  assert.equal(leaderboardPeriod('all', now).start, null)
  const week = leaderboardPeriod('week', now)
  assert.equal(week.start?.toISOString(), '2026-12-07T00:00:00.000Z')
  assert.equal(utcMonthRange(now).start.toISOString(), '2026-12-01T00:00:00.000Z')
  assert.equal(utcMonthRange(now).end.toISOString(), '2027-01-01T00:00:00.000Z')
})

test('friend challenges pay no XP and expire when the window ends', () => {
  assert.equal(challengeRewardXp(), 0)
  const now = new Date('2026-12-13T00:00:00.000Z')
  assert.equal(visibleChallengeStatus('active', new Date('2026-12-12T00:00:00.000Z'), now), 'expired')
  assert.equal(visibleChallengeStatus('completed', new Date('2026-12-12T00:00:00.000Z'), now), 'completed')
  assert.equal(pairIds('b', 'a').userLowId, 'a')
  assert.equal(makeCode(Uint8Array.from([0, 31, 32]), 3), 'A9A')
})
