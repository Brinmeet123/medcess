import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { scenarios } from '@/data/scenarios'
import { evaluatePerformance } from '@/lib/scoring'
import { completeOwnedAttempt } from '@/lib/caseCompletion'
import { z } from 'zod'

const bodySchema = z.object({
  scenarioId: z.string().trim().min(1).max(200),
  attemptId: z.string().trim().min(1),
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
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const json = await req.json()
    const parsed = bodySchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 })
    }

    const {
      scenarioId,
      attemptId,
      messages,
      finalDxId,
      viewedExamSections,
      orderedTests,
      differential,
    } = parsed.data

    const scenario = scenarios.find((s) => s.id === scenarioId)
    if (!scenario) {
      return NextResponse.json({ error: 'Unknown scenario.' }, { status: 404 })
    }

    const userId = session.user.id

    const evalResult = evaluatePerformance(messages, scenario, {
      finalDxId: finalDxId ?? null,
      viewedExamSections,
      orderedTestIds: orderedTests,
      differentialIds: differential?.map((d) => d.dxId) ?? [],
    })

    const outcome = await prisma.$transaction((tx) =>
      completeOwnedAttempt(tx, {
        userId,
        scenarioId,
        attemptId,
        score: evalResult.score,
        feedback: evalResult.feedback,
        rubric: evalResult.rubric,
        messages,
      })
    )

    if ('missing' in outcome) {
      return NextResponse.json({ error: 'Attempt not found or already completed.' }, { status: 409 })
    }

    return NextResponse.json(outcome)
  } catch (e) {
    console.error('scenario/complete:', e)
    return NextResponse.json({ error: 'Failed to complete scenario.' }, { status: 500 })
  }
}
