import assert from 'node:assert/strict'
import test from 'node:test'
import { scenarios } from '../data/scenarios'
import { evaluateAchievements } from '../lib/achievements'
import { validateAdminReason, validateAdminXpAdjustment } from '../lib/adminGamification'
import {
  hiddenAnswerPhrases,
  publicCaseCards,
  publicCaseText,
  scenarioForPlayer,
  sortLibraryCards,
} from '../lib/caseCatalog'
import { assignMissions } from '../lib/missions'

const emptyFacts = {
  attempts: [],
  dailies: [],
  xp: [],
  specialties: [{ name: 'Cardiology', total: 2 }],
}

test('library cards leave hidden answers out of the public text', () => {
  const cards = publicCaseCards(scenarios)
  assert.equal(cards.length, scenarios.length)
  for (const scenario of scenarios) {
    const card = cards.find((item) => item.id === scenario.id)
    assert.ok(card)
    const text = publicCaseText(card).toLowerCase()
    for (const phrase of hiddenAnswerPhrases(scenario)) {
      assert.equal(text.includes(phrase.toLowerCase()), false, `${scenario.id} public text includes "${phrase}"`)
    }
    assert.equal('diagnosisOptions' in card, false)
    assert.equal('dxOverrides' in card, false)
    assert.equal(card.potentialXp > 0, true)
  }
})

test('the player payload does not include the answer key', () => {
  const scenario = scenarios[0]
  const played = scenarioForPlayer(scenario)
  assert.equal(played.teachingPoints.length, 0)
  assert.equal(played.finalDxId, undefined)
  assert.equal(played.debriefConfig, undefined)
  assert.equal(played.aiInstructions.doNotRevealDirectly.length, 0)
  assert.equal(played.dxOverrides?.some((override) => override.yield === 'correct'), false)
  assert.equal(played.diagnosisOptions?.some((option) => option.isCorrect), false)
  assert.equal(scenario.dxOverrides?.some((override) => override.yield === 'correct'), true)
  assert.ok(scenario.teachingPoints.length > 0)
})

test('library sort orders by available XP and completed status', () => {
  const cards = publicCaseCards(scenarios).slice(0, 4)
  const byXp = sortLibraryCards(cards, 'xp', {}, null)
  assert.ok(byXp[0].potentialXp >= byXp[byXp.length - 1].potentialXp)
  const progress = { [cards[1].id]: { status: 'completed', bestScore: 180 } }
  const byCompleted = sortLibraryCards(cards, 'completed', progress, null)
  assert.equal(byCompleted[0].id, cards[1].id)
})

test('admin XP adjustments require a reason and a bounded amount', () => {
  assert.equal(validateAdminXpAdjustment(25, 'Correct a missed award'), null)
  assert.equal(validateAdminXpAdjustment(0, 'Correct a missed award'), 'Enter a whole number from -1000 to 1000, other than zero.')
  assert.equal(validateAdminXpAdjustment(25.5, 'Correct a missed award') != null, true)
  assert.equal(validateAdminXpAdjustment(5000, 'Correct a missed award') != null, true)
  assert.equal(validateAdminReason('too'), 'Enter a reason of at least 8 characters.')
  assert.equal(validateAdminReason('Documented correction'), null)
})

test('disabled achievements and missions stay out of the next assignment', () => {
  const visible = evaluateAchievements(emptyFacts).map((item) => item.id)
  const hidden = evaluateAchievements(emptyFacts, { disabledIds: ['first-patient'] }).map((item) => item.id)
  assert.equal(visible.includes('first-patient'), true)
  assert.equal(hidden.includes('first-patient'), false)
  const missions = assignMissions({
    userId: 'user',
    now: new Date('2026-12-14T12:00:00.000Z'),
    facts: emptyFacts,
    puzzleDates: [],
    hasHardCases: true,
    disabledIds: ['one-case', 'two-cases'],
  }).map((mission) => mission.id)
  assert.equal(missions.includes('one-case'), false)
  assert.equal(missions.includes('two-cases'), false)
})
