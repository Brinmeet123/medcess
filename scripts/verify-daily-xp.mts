import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DAILY_PUZZLES, getPuzzleByDate } from '../data/dailyCases'
import { utcDateKey, utcWeekRange } from '../lib/calendar'
import { diagnosisLabel, matchDiagnosisGuess, suggestDiagnoses } from '../lib/diagnosisMatch'
import { applyDiagnosisGuess, applyGiveUp, freshAttemptState, selectResumeAttempt } from '../lib/dailyCase/engine'
import { toPublicDailyCase } from '../lib/dailyCase/project'
import {
  countWeeklyActivities,
  dailyCaseXp,
  levelMeter,
  practiceProgress,
} from '../lib/xp'

describe('calendar', () => {
  it('uses UTC dates and Monday weeks', () => {
    const friday = new Date(Date.UTC(2026, 11, 11, 23, 30, 0))
    assert.equal(utcDateKey(friday), '2026-12-11')
    assert.equal(utcDateKey(new Date(Date.UTC(2026, 11, 12, 0, 0, 0))), '2026-12-12')
    const week = utcWeekRange(friday)
    assert.equal(utcDateKey(week.start), '2026-12-07')
    assert.equal(utcDateKey(week.end), '2026-12-14')
  })
})

describe('xp', () => {
  it('keeps Daily Case XP at 10 plus 10 and opens Level 2 at 120 XP', () => {
    assert.equal(dailyCaseXp(false), 10)
    assert.equal(dailyCaseXp(true), 20)
    assert.equal(levelMeter(60).level, 1)
    assert.equal(levelMeter(60).percent, 50)
    assert.equal(practiceProgress(120).level, 2)
    assert.equal(practiceProgress(280).level, 3)
    assert.equal(practiceProgress(480).level, 4)
    assert.equal(practiceProgress(680).level, 5)
    assert.equal(practiceProgress(100_000).maxed, false)
  })

  it('counts a daily finish once and ignores the solve bonus', () => {
    const range = utcWeekRange(new Date(Date.UTC(2026, 11, 11)))
    const count = countWeeklyActivities(
      [
        { activityKey: 'daily:2026-12-11:finish', earnedAt: new Date(Date.UTC(2026, 11, 11, 12)) },
        { activityKey: 'daily:2026-12-11:solve', earnedAt: new Date(Date.UTC(2026, 11, 11, 12)) },
        { activityKey: 'daily:2026-12-11:success', earnedAt: new Date(Date.UTC(2026, 11, 11, 12)) },
        { activityKey: 'case:chest-pain-er', earnedAt: new Date(Date.UTC(2026, 11, 8, 12)) },
        { activityKey: 'case:chest-pain-er:first-topup', earnedAt: new Date(Date.UTC(2026, 11, 8, 12)) },
        { activityKey: 'case:old-case', earnedAt: new Date(Date.UTC(2026, 11, 1, 12)) },
      ],
      range
    )
    assert.equal(count, 2)
  })
})

describe('daily case', () => {
  it('keeps one puzzle per date and resumes an open attempt after rollover', () => {
    const dates = DAILY_PUZZLES.map((puzzle) => puzzle.date)
    assert.equal(new Set(dates).size, dates.length)
    assert.equal(getPuzzleByDate('2026-12-11')?.id, 'daily-2026-12-11')
    assert.equal(getPuzzleByDate('2026-01-01'), null)

    const yesterday = {
      status: 'in_progress',
      puzzleDate: '2026-12-10',
      updatedAt: new Date(Date.UTC(2026, 11, 10, 23, 50)),
    }
    const today = {
      status: 'not_used',
      puzzleDate: '2026-12-11',
      updatedAt: new Date(Date.UTC(2026, 11, 11, 0, 5)),
    }
    assert.equal(selectResumeAttempt([yesterday, today], '2026-12-11')?.puzzleDate, '2026-12-10')
    assert.equal(
      selectResumeAttempt(
        [{ ...yesterday, status: 'solved' }],
        '2026-12-11',
        '2026-12-10'
      )?.puzzleDate,
      '2026-12-10'
    )
  })

  it('spends a guess only for a new recognized diagnosis', () => {
    const puzzle = getPuzzleByDate('2026-12-11')
    assert.ok(puzzle)
    let state = freshAttemptState()
    const wrong = applyDiagnosisGuess(
      state,
      { diagnosisId: 'gerd', label: 'GERD', at: 't' },
      puzzle.diagnosisId,
      puzzle.clues.length
    )
    assert.equal(wrong.consumed, true)
    assert.equal(wrong.state.revealedClues, 2)
    assert.equal(wrong.state.status, 'in_progress')
    const duplicate = applyDiagnosisGuess(
      wrong.state,
      { diagnosisId: 'gerd', label: 'GERD', at: 't2' },
      puzzle.diagnosisId,
      puzzle.clues.length
    )
    assert.equal(duplicate.consumed, false)
    assert.equal(duplicate.reason, 'duplicate')
    assert.equal(duplicate.state.guesses.length, 1)

    state = wrong.state
    for (let i = 0; i < 3; i += 1) {
      state = applyDiagnosisGuess(
        state,
        { diagnosisId: `other-${i}`, label: `Other ${i}`, at: 't' },
        puzzle.diagnosisId,
        puzzle.clues.length
      ).state
    }
    assert.equal(state.status, 'in_progress')
    assert.equal(state.revealedClues, 5)
    const last = applyDiagnosisGuess(
      state,
      { diagnosisId: 'migraine', label: 'Migraine', at: 't' },
      puzzle.diagnosisId,
      puzzle.clues.length
    )
    assert.equal(last.state.status, 'failed')
    const solved = applyDiagnosisGuess(
      freshAttemptState(),
      { diagnosisId: puzzle.diagnosisId, label: 'Answer', at: 't' },
      puzzle.diagnosisId,
      puzzle.clues.length
    )
    assert.equal(solved.state.status, 'solved')
    assert.equal(solved.state.revealedClues, 1)
    assert.equal(applyGiveUp(solved.state).changed, false)
    assert.equal(applyGiveUp(freshAttemptState()).state.status, 'gave_up')
  })

  it('hides the answer, later clues, and explanation before the case ends', () => {
    const puzzle = getPuzzleByDate('2026-12-11')
    assert.ok(puzzle)
    const view = toPublicDailyCase({
      puzzle,
      date: puzzle.date,
      attempt: null,
      viewer: 'guest',
      xpConfirmed: false,
      awardedNow: 0,
      lifetimeXp: null,
      level: null,
      xpToNext: null,
      nextLevelAt: null,
    })
    const blob = JSON.stringify(view).toLowerCase()
    assert.equal(view.clues.length, 1)
    assert.equal(view.answer, null)
    assert.equal(view.explanation, null)
    assert.equal(view.relatedCase, null)
    assert.equal(view.xp, null)
    assert.ok(!blob.includes(puzzle.explanation.toLowerCase()))
    assert.ok(!blob.includes(puzzle.clues[1].toLowerCase()))
    assert.ok(!blob.includes(puzzle.diagnosisId))
    const name = diagnosisLabel(puzzle.diagnosisId)
    assert.ok(name)
    assert.ok(!blob.includes(name.toLowerCase()))
  })
})

describe('diagnosis matching', () => {
  it('accepts canonical names and curated aliases, and keeps suggestions broad', () => {
    assert.equal(matchDiagnosisGuess('   ').status, 'blank')
    assert.equal(matchDiagnosisGuess('not-a-real-diagnosis-xyz').status, 'unrecognized')
    assert.equal(matchDiagnosisGuess('STEMI').status, 'matched')
    assert.equal(matchDiagnosisGuess('heart attack').status, 'matched')
    const named = matchDiagnosisGuess('appendicitis')
    assert.equal(named.status, 'matched')
    if (named.status === 'matched') assert.equal(named.diagnosisId, 'appendicitis')
    assert.deepEqual(suggestDiagnoses('   '), [])
    assert.ok(suggestDiagnoses('p').length > 1)
    assert.ok(suggestDiagnoses('pu').some((item) => item.id === 'pe'))
    assert.equal(suggestDiagnoses('heart attack')[0]?.id, 'stemi')
    const broad = suggestDiagnoses('itis')
    assert.ok(broad.length > 1)
    assert.ok(broad.every((item) => !('brief' in item)))
  })
})
