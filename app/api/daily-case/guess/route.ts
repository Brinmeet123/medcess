import { z } from 'zod'
import { actorForDailyMutation, jsonWithGuestCookie } from '@/lib/dailyCase/actor'
import { submitDailyGuess } from '@/lib/dailyCase/store'

const bodySchema = z.object({
  raw: z.string().max(200).optional().default(''),
  diagnosisId: z.string().trim().max(120).optional().nullable(),
  attemptId: z.string().trim().max(80).optional().nullable(),
  puzzleDate: z.string().trim().max(10).optional().nullable(),
})

export async function POST(req: Request) {
  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return jsonWithGuestCookie({ error: 'Invalid guess.' }, null, 400)
    }
    const actor = await actorForDailyMutation()
    const result = await submitDailyGuess({
      ownerKey: actor.ownerKey,
      viewer: actor.viewer,
      raw: parsed.data.raw,
      diagnosisId: parsed.data.diagnosisId,
      attemptId: parsed.data.attemptId,
      puzzleDate: parsed.data.puzzleDate,
    })
    return jsonWithGuestCookie(result, actor.signedGuestCookie)
  } catch (error) {
    console.error('daily-case guess:', error)
    return jsonWithGuestCookie({ error: 'Could not record that guess.' }, null, 500)
  }
}
