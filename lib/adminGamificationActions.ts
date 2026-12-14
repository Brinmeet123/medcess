'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { isAdminUser } from '@/lib/ai/admin'
import { validateAdminReason, validateAdminXpAdjustment } from '@/lib/adminGamification'
import { prisma } from '@/lib/prisma'

async function requireAdmin(): Promise<{ id: string }> {
  if (!(await isAdminUser())) redirect('/')
  const session = await auth()
  if (!session?.user?.id) redirect('/')
  return { id: session.user.id }
}

function finish(error: string | null, ok?: string): never {
  const params = new URLSearchParams()
  if (error) params.set('error', error)
  else if (ok) params.set('notice', ok)
  redirect(`/admin/gamification?${params.toString()}`)
}

async function findUser(username: string) {
  const name = username.trim()
  if (!name) return null
  return prisma.user.findFirst({
    where: { username: { equals: name, mode: 'insensitive' } },
    select: { id: true, username: true },
  })
}

export async function adjustXpAction(formData: FormData) {
  const admin = await requireAdmin()
  const amount = Number(formData.get('amount'))
  const reason = String(formData.get('reason') ?? '')
  const invalid = validateAdminXpAdjustment(amount, reason)
  if (invalid) finish(invalid)
  const user = await findUser(String(formData.get('username') ?? ''))
  if (!user) finish('No account uses that username.')

  await prisma.$transaction(async (tx) => {
    const audit = await tx.adminAuditLog.create({
      data: {
        adminId: admin.id,
        action: 'xp_adjust',
        targetUserId: user.id,
        reason: reason.trim(),
        detail: { amount, username: user.username },
      },
    })
    await tx.xpAward.create({
      data: {
        userId: user.id,
        activityKey: `admin:${audit.id}`,
        amount,
        earnedAt: new Date(),
        source: 'admin_adjust',
        refId: audit.id,
      },
    })
  })
  revalidatePath('/admin/gamification')
  finish(null, `Recorded ${amount > 0 ? '+' : ''}${amount} XP for @${user.username}.`)
}

export async function resetPublicProfileAction(formData: FormData) {
  const admin = await requireAdmin()
  const reason = String(formData.get('reason') ?? '')
  const invalid = validateAdminReason(reason)
  if (invalid) finish(invalid)
  const user = await findUser(String(formData.get('username') ?? ''))
  if (!user) finish('No account uses that username.')

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        publicName: null,
        profileVisibility: 'private',
        leaderboardOptIn: false,
        showAvatar: false,
        showJoinedAt: false,
      },
    })
    await tx.adminAuditLog.create({
      data: {
        adminId: admin.id,
        action: 'profile_reset',
        targetUserId: user.id,
        reason: reason.trim(),
        detail: { username: user.username },
      },
    })
  })
  revalidatePath('/admin/gamification')
  finish(null, `@${user.username} is private and hidden from public boards.`)
}

async function toggleId(kind: 'achievement' | 'mission', id: string, enabled: boolean, reason: string) {
  const admin = await requireAdmin()
  const invalid = validateAdminReason(reason)
  if (invalid) finish(invalid)
  const cleanId = id.trim()
  if (!/^[a-z0-9:-]+$/i.test(cleanId)) finish('Unknown item.')

  await prisma.$transaction(async (tx) => {
    const current = await tx.gamificationSetting.findUnique({ where: { id: 'default' } })
    const field = kind === 'achievement' ? 'disabledAchievementIds' : 'disabledMissionIds'
    const existing = new Set(current?.[field] ?? [])
    if (enabled) existing.delete(cleanId)
    else existing.add(cleanId)
    const next = [...existing].sort()
    await tx.gamificationSetting.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        disabledAchievementIds: kind === 'achievement' ? next : [],
        disabledMissionIds: kind === 'mission' ? next : [],
      },
      update: { [field]: next },
    })
    await tx.adminAuditLog.create({
      data: {
        adminId: admin.id,
        action: enabled ? `${kind}_enable` : `${kind}_disable`,
        reason: reason.trim(),
        detail: { id: cleanId },
      },
    })
  })
  revalidatePath('/admin/gamification')
  revalidatePath('/achievements')
  finish(null, enabled ? `Enabled ${cleanId}.` : `Disabled ${cleanId}.`)
}

export async function toggleAchievementAction(formData: FormData) {
  await toggleId('achievement', String(formData.get('id') ?? ''), formData.get('enabled') === 'true', String(formData.get('reason') ?? ''))
}

export async function toggleMissionAction(formData: FormData) {
  await toggleId('mission', String(formData.get('id') ?? ''), formData.get('enabled') === 'true', String(formData.get('reason') ?? ''))
}
