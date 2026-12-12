import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { createGuestSession, getGuestSessionIdFromCookies, guestActorId, attachGuestSessionCookie } from '@/lib/ai/guestSession'
import { recordGuestCaseCompletion } from '@/lib/caseCompletion'

const bodySchema = z.object({
  scenarioId: z.string().trim().min(1).max(200),
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
  finalDxId: z.string().nullable().optional(),
  viewedExamSections: z.array(z.string()).optional(),
  orderedTests: z.array(z.string()).optional(),
  differential: z
    .array(
      z.object({
        dxId: z.string(),
        rank: z.number().optional(),
        confidence: z.string().optional(),
        note: z.string().optional(),
      })
    )
    .optional(),
})

export async function POST(req: Request) {
  const session = await auth()
  if (session?.user?.id) {
    return NextResponse.json({ error: 'Account completions use the signed-in path.' }, { status: 409 })
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 })
  }

  let guestId = await getGuestSessionIdFromCookies()
  let signed: string | null = null
  if (!guestId) {
    const created = createGuestSession()
    guestId = created.guestId
    signed = created.signedValue
  }

  try {
    const result = await recordGuestCaseCompletion({
      guestKey: guestActorId(guestId),
      scenarioId: parsed.data.scenarioId,
      messages: parsed.data.messages,
      finalDxId: parsed.data.finalDxId,
      viewedExamSections: parsed.data.viewedExamSections,
      orderedTests: parsed.data.orderedTests,
      differential: parsed.data.differential,
    })
    if ('error' in result) {
      const status = result.error === 'unknown_scenario' ? 404 : 403
      return NextResponse.json({ error: 'This case cannot be saved for a guest.' }, { status })
    }
    const response = NextResponse.json(result)
    if (signed) attachGuestSessionCookie(response, signed)
    return response
  } catch (error) {
    console.error('guest-complete:', error)
    return NextResponse.json({ error: 'Could not save this guest case.' }, { status: 500 })
  }
}
