import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { adoptGuestCase } from '@/lib/caseCompletion'
import type { DailyStatus } from '@/lib/dailyCase/types'
import { XP_CONFIG, dailyFinishActivityKey, dailySolveActivityKey } from '@/lib/xp'
import { grantXp } from '@/lib/xpLedger'

type Db = Prisma.TransactionClient

function isTerminal(status: string): boolean {
  return status === 'solved' || status === 'failed' || status === 'gave_up'
}

async function awardFinishedDaily(tx: Db, userId: string, puzzleDate: string, status: DailyStatus, earnedAt: Date) {
  if (!isTerminal(status)) return 0
  const meta = { source: 'daily_case' as const, refId: puzzleDate }
  let granted = 0
  const finish = await grantXp(tx, userId, dailyFinishActivityKey(puzzleDate), XP_CONFIG.dailyFinish, earnedAt, meta)
  if (finish.granted) granted += finish.amount
  if (status === 'solved') {
    const solve = await grantXp(tx, userId, dailySolveActivityKey(puzzleDate), XP_CONFIG.dailySolve, earnedAt, meta)
    if (solve.granted) granted += solve.amount
  }
  return granted
}

export type ClaimResult = {
  daily: { puzzleDate: string; action: 'adopted' | 'kept-account' | 'kept-account-progress'; xpGranted: number }[]
  cases: { scenarioId: string; action: 'adopted' | 'kept-account'; xpGranted: number }[]
}

/**
 * Move this browser's verified guest results onto the signed-in account.
 * A completed account result is kept. XP is granted only inside this transaction,
 * and the ledger unique key blocks a second award. Each guest row is claimed once.
 */
export async function claimGuestProgress(userId: string, guestId: string): Promise<ClaimResult> {
  const guestKey = `guest:${guestId}`
  return prisma.$transaction(async (tx) => {
    const result: ClaimResult = { daily: [], cases: [] }

    await tx.$queryRaw`SELECT "id" FROM "DailyCaseAttempt" WHERE "ownerKey" = ${guestKey} AND "claimedAt" IS NULL FOR UPDATE`
    await tx.$queryRaw`SELECT "id" FROM "GuestCaseCompletion" WHERE "guestKey" = ${guestKey} AND "claimedAt" IS NULL FOR UPDATE`

    const guestAttempts = await tx.dailyCaseAttempt.findMany({
      where: { ownerKey: guestKey, claimedAt: null },
    })

    for (const guest of guestAttempts) {
      const account = await tx.dailyCaseAttempt.findUnique({
        where: { ownerKey_puzzleDate: { ownerKey: userId, puzzleDate: guest.puzzleDate } },
      })
      const guestTerminal = isTerminal(guest.status)

      if (account && isTerminal(account.status)) {
        await tx.dailyCaseAttempt.update({
          where: { id: guest.id },
          data: { claimedAt: new Date(), claimedByUserId: userId },
        })
        result.daily.push({ puzzleDate: guest.puzzleDate, action: 'kept-account', xpGranted: 0 })
        continue
      }

      if (account && !isTerminal(account.status) && guestTerminal) {
        const updated = await tx.dailyCaseAttempt.update({
          where: { id: account.id },
          data: {
            puzzleId: guest.puzzleId,
            guesses: guest.guesses as Prisma.InputJsonValue,
            revealedClues: guest.revealedClues,
            status: guest.status,
            finishedAt: guest.finishedAt ?? new Date(),
            version: { increment: 1 },
          },
        })
        await tx.dailyCaseAttempt.update({
          where: { id: guest.id },
          data: { claimedAt: new Date(), claimedByUserId: userId },
        })
        const xpGranted = await awardFinishedDaily(
          tx,
          userId,
          updated.puzzleDate,
          updated.status as DailyStatus,
          updated.finishedAt ?? guest.createdAt
        )
        result.daily.push({ puzzleDate: guest.puzzleDate, action: 'adopted', xpGranted })
        continue
      }

      if (account && !guestTerminal) {
        await tx.dailyCaseAttempt.update({
          where: { id: guest.id },
          data: { claimedAt: new Date(), claimedByUserId: userId },
        })
        result.daily.push({ puzzleDate: guest.puzzleDate, action: 'kept-account-progress', xpGranted: 0 })
        continue
      }

      const moved = await tx.dailyCaseAttempt.update({
        where: { id: guest.id },
        data: { ownerKey: userId, claimedAt: new Date(), claimedByUserId: userId },
      })
      const xpGranted = guestTerminal
        ? await awardFinishedDaily(
            tx,
            userId,
            moved.puzzleDate,
            moved.status as DailyStatus,
            moved.finishedAt ?? moved.createdAt
          )
        : 0
      result.daily.push({ puzzleDate: guest.puzzleDate, action: 'adopted', xpGranted })
    }

    const guestCases = await tx.guestCaseCompletion.findMany({
      where: { guestKey, claimedAt: null },
    })
    for (const row of guestCases) {
      const adopted = await adoptGuestCase(tx, userId, row)
      result.cases.push({ scenarioId: row.scenarioId, action: adopted.action, xpGranted: adopted.xpGranted })
    }

    return result
  })
}

export async function claimGuestProgressIfPresent(userId: string | null, guestId: string | null): Promise<ClaimResult | null> {
  if (!userId || !guestId) return null
  return claimGuestProgress(userId, guestId)
}
