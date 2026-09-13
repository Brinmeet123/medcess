import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { listVisibleTestimonials, submitUserTestimonial, userTestimonialSubmitSchema } from '@/lib/testimonials'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  const rows = await listVisibleTestimonials()
  return NextResponse.json({ rows })
}

export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Sign in to submit a testimonial.' }, { status: 401 })
  }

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

  try {
    const { row, duplicate } = await submitUserTestimonial(session.user.id, parsed.data)
    return NextResponse.json(
      {
        row,
        duplicate,
        message:
          'Your testimonial has been submitted for review. It will appear on the homepage after an admin approves it.',
      },
      { status: duplicate ? 200 : 201 }
    )
  } catch (err) {
    console.error('testimonial submit:', err)
    return NextResponse.json({ error: 'Could not submit testimonial.' }, { status: 500 })
  }
}
