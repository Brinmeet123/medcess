import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import {
  deleteOwnTestimonial,
  updateOwnTestimonial,
  userTestimonialSubmitSchema,
} from '@/lib/testimonials'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const id = params.id
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = userTestimonialSubmitSchema.safeParse(body)
  if (!parsed.success) {
    const msg =
      Object.values(parsed.error.flatten().fieldErrors)
        .flat()
        .find(Boolean) ?? 'Invalid input'
    return NextResponse.json({ error: msg }, { status: 400 })
  }

  const row = await updateOwnTestimonial(id, session.user.id, parsed.data)
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    row,
    message:
      'Your testimonial was updated and is pending review. It will appear on the homepage after an admin approves it.',
  })
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const id = params.id
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const ok = await deleteOwnTestimonial(id, session.user.id)
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
