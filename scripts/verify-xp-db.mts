/**
 * Exercises the XP ledger and Daily Case against the configured database.
 * Creates temporary users and deletes them before exiting.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
function loadEnvFile(file: string) {
  try {
    const text = readFileSync(file, 'utf8')
    for (const line of text.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq <= 0) continue
      const key = trimmed.slice(0, eq).trim()
      let value = trimmed.slice(eq + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (process.env[key] == null || process.env[key] === '') process.env[key] = value
    }
  } catch {
    /* optional file */
  }
}

loadEnvFile('.env')
loadEnvFile('.env.local')
if (!process.env.DIRECT_URL && process.env.DATABASE_URL) {
  process.env.DIRECT_URL = process.env.DATABASE_URL
}

if (!process.env.DATABASE_URL) {
  console.log('SKIP database checks: DATABASE_URL is not set')
  process.exit(0)
}

const { prisma } = await import('../lib/prisma')
const { submitDailyGuess, loadDailyCaseView } = await import('../lib/dailyCase/store')
const { claimGuestProgress } = await import('../lib/progressClaim')
const { grantXp } = await import('../lib/xpLedger')
const { previewCaseXp, diagnosisCorrectFromRubric, perfectFromAttempt } = await import('../lib/xpPlan')
const { getPuzzleByDate } = await import('../data/dailyCases')

const stamp = randomBytes(4).toString('hex')
const createdUserIds: string[] = []

async function makeUser(label: string) {
  const user = await prisma.user.create({
    data: {
      username: `xpv_${label}_${stamp}`,
      email: `xpv_${label}_${stamp}@example.com`,
      password: 'verify-only-not-a-login',
      name: 'XP Verify',
    },
  })
  createdUserIds.push(user.id)
  return user
}

try {
  const puzzle = getPuzzleByDate('2026-12-11')
  assert.ok(puzzle, 'starter puzzle for 2026-12-11')

  const alice = await makeUser('alice')
  const bob = await makeUser('bob')

  const wrong = 'gerd'
  const [first, second] = await Promise.all([
    submitDailyGuess({
      ownerKey: alice.id,
      viewer: 'account',
      raw: wrong,
      puzzleDate: puzzle.date,
      now: new Date(Date.UTC(2026, 11, 11, 18, 0, 0)),
    }),
    submitDailyGuess({
      ownerKey: alice.id,
      viewer: 'account',
      raw: wrong,
      puzzleDate: puzzle.date,
      now: new Date(Date.UTC(2026, 11, 11, 18, 0, 1)),
    }),
  ])
  assert.equal(first.view.guesses.length + second.view.guesses.length > 0, true)
  const afterDuplicate = await loadDailyCaseView({
    ownerKey: alice.id,
    viewer: 'account',
    focusDate: puzzle.date,
    now: new Date(Date.UTC(2026, 11, 12, 1, 0, 0)),
  })
  assert.equal(afterDuplicate.puzzleId, puzzle.id)
  assert.equal(afterDuplicate.guesses.length, 1)
  assert.equal(afterDuplicate.remainingGuesses, 4)
  assert.equal(afterDuplicate.explanation, null)
  assert.equal(JSON.stringify(afterDuplicate).includes(puzzle.diagnosisId), false)

  const other = await submitDailyGuess({
    ownerKey: alice.id,
    viewer: 'account',
    raw: 'migraine',
    attemptId: afterDuplicate.attemptId,
    puzzleDate: puzzle.date,
    now: new Date(Date.UTC(2026, 11, 12, 2, 0, 0)),
  })
  assert.equal(other.consumed, true)
  assert.equal(other.view.puzzleId, puzzle.id)
  assert.equal(other.view.guesses.length, 2)

  const blank = await submitDailyGuess({
    ownerKey: alice.id,
    viewer: 'account',
    raw: '   ',
    attemptId: other.view.attemptId,
    puzzleDate: puzzle.date,
  })
  assert.equal(blank.consumed, false)
  assert.equal(blank.reason, 'blank')
  assert.equal(blank.view.guesses.length, 2)

  const unknown = await submitDailyGuess({
    ownerKey: alice.id,
    viewer: 'account',
    raw: 'not-a-real-diagnosis-xyz',
    attemptId: other.view.attemptId,
    puzzleDate: puzzle.date,
  })
  assert.equal(unknown.consumed, false)
  assert.equal(unknown.reason, 'unrecognized')
  assert.equal(unknown.view.guesses.length, 2)

  const solved = await submitDailyGuess({
    ownerKey: alice.id,
    viewer: 'account',
    raw: 'acute appendicitis',
    attemptId: other.view.attemptId,
    puzzleDate: puzzle.date,
  })
  assert.equal(solved.view.status, 'solved')
  assert.equal(solved.view.xp?.confirmed, true)
  assert.equal(solved.view.xp?.forThisActivity, 50)
  const again = await submitDailyGuess({
    ownerKey: alice.id,
    viewer: 'account',
    raw: 'acute appendicitis',
    attemptId: solved.view.attemptId,
    puzzleDate: puzzle.date,
  })
  assert.equal(again.consumed, false)
  const awards = await prisma.xpAward.findMany({ where: { userId: alice.id } })
  assert.equal(awards.length, 1)
  assert.equal(
    awards.reduce((sum, award) => sum + award.amount, 0),
    50
  )

  const bobView = await loadDailyCaseView({
    ownerKey: bob.id,
    viewer: 'account',
    focusDate: puzzle.date,
    now: new Date(Date.UTC(2026, 11, 11, 12)),
  })
  assert.equal(bobView.attemptId, null)
  assert.equal(bobView.guesses.length, 0)
  assert.equal(bobView.explanation, null)

  const early = getPuzzleByDate('2026-12-08')
  assert.ok(early)
  const guestKey = `guest:verify${stamp}`
  const guestFinish = await submitDailyGuess({
    ownerKey: guestKey,
    viewer: 'guest',
    raw: early.diagnosisId,
    puzzleDate: early.date,
    now: new Date(Date.UTC(2026, 11, 8, 15)),
  })
  assert.equal(guestFinish.view.status, 'solved')
  assert.equal(guestFinish.view.xp?.confirmed, false)

  const claim = await claimGuestProgress(bob.id, `verify${stamp}`)
  assert.equal(claim.daily.length, 1)
  assert.equal(claim.daily[0]?.xpGranted, 50)
  const claimAgain = await claimGuestProgress(bob.id, `verify${stamp}`)
  assert.equal(claimAgain.daily.length, 0)
  const { recordGuestCaseCompletion } = await import('../lib/caseCompletion')
  const guestCase = await recordGuestCaseCompletion({
    guestKey,
    scenarioId: 'chest-pain-er',
    messages: [
      { role: 'doctor', content: 'When did the chest pain start and does it radiate?' },
      { role: 'patient', content: 'It started on the stairs and went to my arm.' },
    ],
    finalDxId: 'stemi',
    viewedExamSections: ['cardiovascular'],
    orderedTests: ['ecg'],
    differential: [{ dxId: 'stemi' }],
  })
  assert.equal('error' in guestCase, false)
  if (!('error' in guestCase)) {
    assert.equal(guestCase.xp.confirmed, false)
    assert.equal(
      guestCase.xp.potential,
      previewCaseXp({
        scenarioId: 'chest-pain-er',
        difficulty: 'Beginner',
        diagnosisCorrect: diagnosisCorrectFromRubric(guestCase.rubric),
        perfect: perfectFromAttempt(guestCase.score, guestCase.rubric),
      }).potential
    )
    const replay = await recordGuestCaseCompletion({
      guestKey,
      scenarioId: 'chest-pain-er',
      messages: [{ role: 'doctor', content: 'again' }],
      finalDxId: 'gerd',
    })
    assert.equal('error' in replay, false)
    if (!('error' in replay)) {
      assert.equal(replay.alreadyStored, true)
      assert.equal(replay.score, guestCase.score)
    }
  }
  const claimedCase = await claimGuestProgress(bob.id, `verify${stamp}`)
  assert.equal(claimedCase.cases[0]?.action, 'adopted')
  assert.ok((claimedCase.cases[0]?.xpGranted ?? 0) >= 50)
  const claimedAgain = await claimGuestProgress(bob.id, `verify${stamp}`)
  assert.equal(claimedAgain.cases.length, 0)

  const bobAwards = await prisma.xpAward.findMany({ where: { userId: bob.id } })
  const dailyTotal = bobAwards
    .filter((award) => award.activityKey.startsWith('daily:'))
    .reduce((sum, award) => sum + award.amount, 0)
  assert.equal(dailyTotal, 50)
  const caseAwardForBob = bobAwards.find((award) => award.activityKey === 'case:chest-pain-er:first')
  assert.equal(caseAwardForBob?.amount, 50)
  const replayAward = await prisma.xpAward.findMany({ where: { userId: bob.id, activityKey: 'case:chest-pain-er:first' } })
  assert.equal(replayAward.length, 1)

  await prisma.scenarioAttempt.create({
    data: {
      userId: alice.id,
      scenarioId: 'chest-pain-er',
      status: 'completed',
      score: 80,
      feedback: 'verify',
    },
  })
  const backfill = readFileSync(
    'prisma/migrations/20261211190000_practice_xp_daily_case/migration.sql',
    'utf8'
  )
  const insert = backfill.slice(backfill.indexOf('INSERT INTO "XpAward"'))
  await prisma.$executeRawUnsafe(insert)
  await prisma.$executeRawUnsafe(insert)
  const caseAward = await prisma.xpAward.findUnique({
    where: { userId_activityKey: { userId: alice.id, activityKey: 'case:chest-pain-er' } },
  })
  assert.ok(caseAward)
  assert.equal(caseAward.amount, 56)

  await prisma.$transaction(async (tx) => {
    const firstGrant = await grantXp(tx, alice.id, 'case:chest-pain-er', 999, new Date())
    const secondGrant = await grantXp(tx, alice.id, 'case:chest-pain-er', 999, new Date())
    assert.equal(firstGrant.granted, false)
    assert.equal(secondGrant.granted, false)
  })

  console.log('Database XP and Daily Case checks passed')
} finally {
  if (createdUserIds.length > 0) {
    await prisma.dailyCaseAttempt.deleteMany({
      where: { ownerKey: { in: createdUserIds } },
    })
    await prisma.dailyCaseAttempt.deleteMany({
      where: { ownerKey: { startsWith: `guest:verify${stamp}` } },
    })
    await prisma.guestCaseCompletion.deleteMany({
      where: { guestKey: { startsWith: `guest:verify${stamp}` } },
    })
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } })
  }
  await prisma.$disconnect()
}
