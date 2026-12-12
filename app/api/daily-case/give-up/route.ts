import { z } from 'zod'
import { actorForDailyMutation, jsonWithGuestCookie } from '@/lib/dailyCase/actor'
import { giveUpDailyCase } from '@/lib/dailyCase/store'

const bodySchema = z.object({
  attemptId: z.string().trim().max(80).optional().nullable(),
  puzzleDate: z.string().trim().max(10).optional().nullable(),
})

export async function POST(req: Request) {
  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return jsonWithGuestCookie({ error: 'Invalid request.' }, null, 400)
    }
    const actor = await actorForDailyMutation()
    const result = await giveUpDailyCase({
      ownerKey: actor.ownerKey,
      viewer: actor.viewer,
      attemptId: parsed.data.attemptId,
      puzzleDate: parsed.data.puzzleDate,
    })
    return jsonWithGuestCookie(result, actor.signedGuestCookie)
  } catch (error) {
    console.error('daily-case give-up:', error)
    return jsonWithGuestCookie({ error: 'Could not reveal the Daily Case.' }, null, 500)
  }
}
