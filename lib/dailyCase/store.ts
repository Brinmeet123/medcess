import { randomUUID } from 'crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getPuzzleByDate, getPuzzleById, type DailyPuzzle } from '@/data/dailyCases'
import { utcDateKey, isUtcDateKey } from '@/lib/calendar'
import { matchDiagnosisGuess } from '@/lib/diagnosisMatch'
import { applyDiagnosisGuess, applyGiveUp, freshAttemptState, selectResumeAttempt } from '@/lib/dailyCase/engine'
import { puzzleForAttempt, toPublicDailyCase, unavailableDailyCase } from '@/lib/dailyCase/project'
import {
  type AttemptState,
  type DailyGuess,
  type DailyMutationResponse,
  type DailyStatus,
  type PublicDailyCase,
} from '@/lib/dailyCase/types'
import { practiceSnapshot } from '@/lib/xpLedger'

type Db = Prisma.TransactionClient

async function syncAccountEngagement(tx: Db, ownerKey: string, now: Date): Promise<void> {
  if (ownerKey.startsWith('guest:')) return
  const { syncEngagement } = await import('@/lib/engagement')
  await syncEngagement(tx, ownerKey, now)
}

type AttemptRow = {
  id: string
  ownerKey: string
  puzzleId: string
  puzzleDate: string
  guesses: Prisma.JsonValue
  revealedClues: number
  status: string
  updatedAt: Date
  finishedAt: Date | null
  version: number
}

function parseStatus(status: string): DailyStatus {
  if (status === 'solved' || status === 'failed' || status === 'gave_up' || status === 'in_progress') {
    return status
  }
  return 'in_progress'
}

export function parseGuesses(value: unknown): DailyGuess[] {
  if (!Array.isArray(value)) return []
  const guesses: DailyGuess[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    if (typeof row.diagnosisId !== 'string' || typeof row.label !== 'string') continue
    guesses.push({
      diagnosisId: row.diagnosisId,
      label: row.label,
      at: typeof row.at === 'string' ? row.at : new Date(0).toISOString(),
    })
  }
  return guesses
}

function toState(row: AttemptRow): AttemptState & { id: string } {
  return {
    id: row.id,
    guesses: parseGuesses(row.guesses),
    status: parseStatus(row.status),
    revealedClues: row.revealedClues,
  }
}

function isAccountOwner(ownerKey: string): boolean {
  return !ownerKey.startsWith('guest:')
}

async function projectRow(
  tx: Db | typeof prisma,
  row: AttemptRow | null,
  puzzle: DailyPuzzle | null,
  date: string,
  viewer: PublicDailyCase['viewer'],
  awardedNow = 0
): Promise<PublicDailyCase> {
  const account = viewer === 'account'
  const terminal = row ? parseStatus(row.status) !== 'in_progress' : false
  let snapshot = null
  let confirmed = false
  if (account && row && isAccountOwner(row.ownerKey)) {
    snapshot = await practiceSnapshot(tx, row.ownerKey)
    if (terminal) confirmed = true
  }
  return toPublicDailyCase({
    puzzle,
    date,
    attempt: row ? toState(row) : null,
    viewer,
    xpConfirmed: confirmed,
    awardedNow,
    lifetimeXp: snapshot?.lifetimeXp ?? null,
    level: snapshot?.level ?? null,
    xpToNext: snapshot?.xpToNext ?? null,
    nextLevelAt: snapshot?.nextLevelAt ?? null,
  })
}

async function awardDailyIfNeeded(tx: Db, row: AttemptRow): Promise<number> {
  if (!isAccountOwner(row.ownerKey)) return 0
  const status = parseStatus(row.status)
  if (status !== 'solved' && status !== 'failed' && status !== 'gave_up') return 0
  const earnedAt = row.finishedAt ?? new Date()
  const { grantXp } = await import('@/lib/xpLedger')
  const { XP_CONFIG, dailyFinishActivityKey, dailySolveActivityKey } = await import('@/lib/xp')
  const meta = { source: 'daily_case' as const, refId: row.puzzleDate }
  let granted = 0
  const finish = await grantXp(tx, row.ownerKey, dailyFinishActivityKey(row.puzzleDate), XP_CONFIG.dailyFinish, earnedAt, meta)
  if (finish.granted) granted += finish.amount
  if (status === 'solved') {
    const solve = await grantXp(tx, row.ownerKey, dailySolveActivityKey(row.puzzleDate), XP_CONFIG.dailySolve, earnedAt, meta)
    if (solve.granted) granted += solve.amount
  }
  return granted
}

export async function loadDailyCaseView(input: {
  ownerKey: string | null
  viewer: PublicDailyCase['viewer']
  focusDate?: string | null
  now?: Date
}): Promise<PublicDailyCase> {
  const now = input.now ?? new Date()
  const today = utcDateKey(now)
  const focus = input.focusDate && isUtcDateKey(input.focusDate) ? input.focusDate : null

  if (!input.ownerKey) {
    const puzzle = getPuzzleByDate(today)
    return projectRow(prisma, null, puzzle, today, input.viewer)
  }

  const rows = await prisma.dailyCaseAttempt.findMany({
    where: { ownerKey: input.ownerKey },
  })
  const selected = selectResumeAttempt(rows, today, focus)
  if (selected) {
    const puzzle = puzzleForAttempt(selected.puzzleId, selected.puzzleDate)
    return projectRow(prisma, selected, puzzle, selected.puzzleDate, input.viewer)
  }

  const puzzle = getPuzzleByDate(today)
  return projectRow(prisma, null, puzzle, today, input.viewer)
}

async function lockAttempt(tx: Db, id: string): Promise<AttemptRow | null> {
  await tx.$queryRaw`SELECT "id" FROM "DailyCaseAttempt" WHERE "id" = ${id} FOR UPDATE`
  return tx.dailyCaseAttempt.findUnique({ where: { id } })
}

async function createAttempt(tx: Db, ownerKey: string, puzzle: DailyPuzzle): Promise<AttemptRow> {
  const state = freshAttemptState()
  await tx.$executeRaw`
    INSERT INTO "DailyCaseAttempt" (
      "id", "ownerKey", "puzzleId", "puzzleDate", "guesses", "revealedClues", "status", "createdAt", "updatedAt", "version"
    )
    VALUES (
      ${randomUUID()},
      ${ownerKey},
      ${puzzle.id},
      ${puzzle.date},
      ${JSON.stringify(state.guesses)}::jsonb,
      ${state.revealedClues},
      ${state.status},
      NOW(),
      NOW(),
      0
    )
    ON CONFLICT ("ownerKey", "puzzleDate") DO NOTHING
  `
  const row = await tx.dailyCaseAttempt.findUnique({
    where: { ownerKey_puzzleDate: { ownerKey, puzzleDate: puzzle.date } },
  })
  if (!row) throw new Error('Could not open the Daily Case attempt.')
  return row
}

function resolvePuzzle(input: { attempt: AttemptRow | null; puzzleDate?: string | null; now: Date }): {
  puzzle: DailyPuzzle | null
  date: string
} {
  if (input.attempt) {
    return {
      puzzle: puzzleForAttempt(input.attempt.puzzleId, input.attempt.puzzleDate),
      date: input.attempt.puzzleDate,
    }
  }
  const requested = input.puzzleDate && isUtcDateKey(input.puzzleDate) ? input.puzzleDate : utcDateKey(input.now)
  return { puzzle: getPuzzleByDate(requested), date: requested }
}

export async function submitDailyGuess(input: {
  ownerKey: string
  viewer: PublicDailyCase['viewer']
  raw: string
  diagnosisId?: string | null
  attemptId?: string | null
  puzzleDate?: string | null
  now?: Date
}): Promise<DailyMutationResponse> {
  const now = input.now ?? new Date()
  const seeded = await findOwnedAttempt(input.ownerKey, input.attemptId, input.puzzleDate)
  const { puzzle, date } = resolvePuzzle({ attempt: seeded, puzzleDate: input.puzzleDate, now })
  if (!puzzle) {
    return {
      consumed: false,
      reason: 'unscheduled',
      view: unavailableDailyCase(date, input.viewer),
    }
  }

  const fromId = input.diagnosisId?.trim()
    ? matchDiagnosisGuess(input.diagnosisId, puzzle.aliases)
    : null
  const fromText = matchDiagnosisGuess(input.raw ?? '', puzzle.aliases)
  const resolved = fromId?.status === 'matched' ? fromId : fromText

  if (resolved.status === 'blank' || resolved.status === 'unrecognized') {
    const view = await projectRow(prisma, seeded, puzzle, date, input.viewer)
    return { consumed: false, reason: resolved.status, view }
  }

  const applied = await prisma.$transaction(async (tx) => {
    let row = seeded
      ? await lockAttempt(tx, seeded.id)
      : await tx.dailyCaseAttempt.findUnique({
          where: { ownerKey_puzzleDate: { ownerKey: input.ownerKey, puzzleDate: puzzle.date } },
        })
    if (row && row.ownerKey !== input.ownerKey) row = null
    if (!row) row = await createAttempt(tx, input.ownerKey, puzzle)
    else row = (await lockAttempt(tx, row.id)) ?? row

    const lockedPuzzle = getPuzzleById(row.puzzleId) ?? puzzle
    const current = toState(row)
    const next = applyDiagnosisGuess(
      current,
      { diagnosisId: resolved.diagnosisId, label: resolved.label, at: now.toISOString() },
      lockedPuzzle.diagnosisId,
      lockedPuzzle.clues.length
    )

    if (!next.consumed) {
      const view = await projectRow(tx, row, lockedPuzzle, row.puzzleDate, input.viewer)
      return { consumed: false as const, reason: next.reason, view }
    }

    const finished = next.state.status !== 'in_progress'
    const updated = await tx.dailyCaseAttempt.update({
      where: { id: row.id },
      data: {
        guesses: next.state.guesses as unknown as Prisma.InputJsonValue,
        revealedClues: next.state.revealedClues,
        status: next.state.status,
        finishedAt: finished ? row.finishedAt ?? now : row.finishedAt,
        version: { increment: 1 },
      },
    })
    const awardedNow = finished ? await awardDailyIfNeeded(tx, updated) : 0
    if (finished) await syncAccountEngagement(tx, input.ownerKey, now)
    const view = await projectRow(tx, updated, lockedPuzzle, updated.puzzleDate, input.viewer, awardedNow)
    return { consumed: true as const, reason: 'ok' as const, view }
  })

  return applied
}

export async function giveUpDailyCase(input: {
  ownerKey: string
  viewer: PublicDailyCase['viewer']
  attemptId?: string | null
  puzzleDate?: string | null
  now?: Date
}): Promise<DailyMutationResponse> {
  const now = input.now ?? new Date()
  const seeded = await findOwnedAttempt(input.ownerKey, input.attemptId, input.puzzleDate)
  const { puzzle, date } = resolvePuzzle({ attempt: seeded, puzzleDate: input.puzzleDate, now })
  if (!puzzle) {
    return {
      consumed: false,
      reason: 'unscheduled',
      view: unavailableDailyCase(date, input.viewer),
    }
  }

  return prisma.$transaction(async (tx) => {
    let row = seeded
      ? await lockAttempt(tx, seeded.id)
      : await tx.dailyCaseAttempt.findUnique({
          where: { ownerKey_puzzleDate: { ownerKey: input.ownerKey, puzzleDate: puzzle.date } },
        })
    if (row && row.ownerKey !== input.ownerKey) row = null
    if (!row) row = await createAttempt(tx, input.ownerKey, puzzle)
    else row = (await lockAttempt(tx, row.id)) ?? row

    const lockedPuzzle = getPuzzleById(row.puzzleId) ?? puzzle
    const next = applyGiveUp(toState(row))
    if (!next.changed) {
      const view = await projectRow(tx, row, lockedPuzzle, row.puzzleDate, input.viewer)
      return { consumed: false, reason: 'finished' as const, view }
    }
    const updated = await tx.dailyCaseAttempt.update({
      where: { id: row.id },
      data: {
        status: next.state.status,
        finishedAt: now,
        version: { increment: 1 },
      },
    })
    const awardedNow = await awardDailyIfNeeded(tx, updated)
    await syncAccountEngagement(tx, input.ownerKey, now)
    const view = await projectRow(tx, updated, lockedPuzzle, updated.puzzleDate, input.viewer, awardedNow)
    return { consumed: true, reason: 'ok' as const, view }
  })
}

async function findOwnedAttempt(
  ownerKey: string,
  attemptId?: string | null,
  puzzleDate?: string | null
): Promise<AttemptRow | null> {
  if (attemptId) {
    const row = await prisma.dailyCaseAttempt.findFirst({
      where: { id: attemptId, ownerKey },
    })
    if (row) return row
  }
  if (puzzleDate && isUtcDateKey(puzzleDate)) {
    return prisma.dailyCaseAttempt.findUnique({
      where: { ownerKey_puzzleDate: { ownerKey, puzzleDate } },
    })
  }
  return null
}

export function actorViewer(ownerKey: string | null): PublicDailyCase['viewer'] {
  return ownerKey && isAccountOwner(ownerKey) ? 'account' : 'guest'
}
