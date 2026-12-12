import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import {
  generateResetToken,
  getAppUrl,
  hashResetToken,
  sendPasswordResetEmail,
} from '@/lib/passwordReset'

const FORGOT_PASSWORD_SUCCESS = {
  success: true,
  message: 'If an account exists with this email, a password reset link has been sent.',
} as const

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Invalid email'),
})

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = forgotPasswordSchema.safeParse(body)
    if (!parsed.success) {
      const msg = parsed.error.flatten().fieldErrors
      const first =
        Object.values(msg)
          .flat()
          .find(Boolean) ?? 'Invalid input'
      return NextResponse.json({ error: first }, { status: 400 })
    }

    const emailNorm = parsed.data.email.toLowerCase()
    const user = await prisma.user.findUnique({
      where: { email: emailNorm },
      select: { id: true, email: true },
    })

    if (user) {
      const rawToken = generateResetToken()
      const tokenHash = hashResetToken(rawToken)
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS)

      await prisma.passwordResetToken.deleteMany({
        where: {
          userId: user.id,
          usedAt: null,
        },
      })

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      })

      const appUrl = getAppUrl({ headers: req.headers })
      const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`
      await sendPasswordResetEmail(user.email, resetUrl)
    }

    return NextResponse.json(FORGOT_PASSWORD_SUCCESS)
  } catch (e) {
    console.error('forgot-password error:', e)
    return NextResponse.json(FORGOT_PASSWORD_SUCCESS)
  }
}
