import { z } from 'zod'
import { prisma } from '@/lib/prisma'

/** Suggested roles for the submit and admin forms (optional hints — level is free text). */
export const TESTIMONIAL_LEVEL_SUGGESTIONS = [
  'High School Student',
  'College Student',
  'Medical Student',
  'First-year medical student',
  'Second-year medical student',
  'Third-year medical student',
  'Fourth-year medical student',
  'Resident physician',
  'Teacher',
  'Doctor',
  'Professor',
  'HOSA advisor',
  'Healthcare professional',
] as const

export const TESTIMONIAL_STATUSES = ['pending', 'approved', 'rejected'] as const
export type TestimonialStatus = (typeof TESTIMONIAL_STATUSES)[number]

export const ANONYMOUS_DISPLAY_NAME = 'Anonymous'

const DUPLICATE_WINDOW_MS = 60_000

const submitterSelect = {
  id: true,
  name: true,
  email: true,
  username: true,
} as const

export type TestimonialSubmitter = {
  id: string
  name: string | null
  email: string
  username: string
}

export const testimonialInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  text: z.string().trim().min(1, 'Testimonial text is required').max(4000),
  level: z.string().trim().min(1, 'Role is required').max(120),
  organization: z.string().trim().max(200),
  specialty: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  photoUrl: z
    .string()
    .max(600_000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  rating: z
    .number()
    .int()
    .min(1)
    .max(5)
    .optional()
    .nullable()
    .transform((v) => (v == null ? null : v)),
  visible: z.boolean().optional().default(true),
  anonymous: z.boolean().optional().default(false),
  sortOrder: z.number().int().optional(),
})

export type TestimonialInput = z.infer<typeof testimonialInputSchema>

export const userTestimonialSubmitSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  text: z.string().trim().min(1, 'Testimonial text is required').max(4000),
  level: z.string().trim().min(1, 'Role is required').max(120),
  organization: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : '')),
  anonymous: z.boolean().optional().default(false),
})

export type UserTestimonialSubmitInput = z.infer<typeof userTestimonialSubmitSchema>

export const testimonialAdminPatchSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120).optional(),
  text: z.string().trim().min(1, 'Testimonial text is required').max(4000).optional(),
  level: z.string().trim().min(1, 'Role is required').max(120).optional(),
  organization: z.string().trim().max(200).optional(),
  specialty: z.string().trim().max(160).nullable().optional(),
  photoUrl: z.string().max(600_000).nullable().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  visible: z.boolean().optional(),
  anonymous: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  status: z.enum(TESTIMONIAL_STATUSES).optional(),
})

export type TestimonialAdminPatch = z.infer<typeof testimonialAdminPatchSchema>

export type PublicTestimonial = {
  id: string
  name: string
  text: string
  level: string
  organization: string
  specialty: string | null
  photoUrl: string | null
  rating: number | null
  sortOrder: number
}

export type OwnTestimonial = PublicTestimonial & {
  status: TestimonialStatus
  anonymous: boolean
  createdAt: string
  updatedAt: string
}

export type AdminTestimonial = PublicTestimonial & {
  visible: boolean
  status: TestimonialStatus
  anonymous: boolean
  userId: string | null
  submitter: TestimonialSubmitter | null
  createdAt: string
  updatedAt: string
}

type TestimonialRow = {
  id: string
  name: string
  text: string
  level: string
  organization: string
  specialty: string | null
  photoUrl: string | null
  rating: number | null
  sortOrder: number
  visible: boolean
  status: string
  anonymous: boolean
  userId: string | null
  createdAt: Date
  updatedAt: Date
  user?: TestimonialSubmitter | null
}

function normalizeStatus(status: string): TestimonialStatus {
  if (status === 'pending' || status === 'approved' || status === 'rejected') return status
  return 'approved'
}

function toPublic(row: Pick<
  TestimonialRow,
  'id' | 'name' | 'text' | 'level' | 'organization' | 'specialty' | 'photoUrl' | 'rating' | 'sortOrder' | 'anonymous'
>): PublicTestimonial {
  const anonymous = Boolean(row.anonymous)
  return {
    id: row.id,
    name: anonymous ? ANONYMOUS_DISPLAY_NAME : row.name,
    text: row.text,
    level: row.level,
    organization: row.organization,
    specialty: row.specialty,
    photoUrl: anonymous ? null : row.photoUrl,
    rating: row.rating,
    sortOrder: row.sortOrder,
  }
}

function toOwn(row: TestimonialRow): OwnTestimonial {
  return {
    id: row.id,
    name: row.name,
    text: row.text,
    level: row.level,
    organization: row.organization,
    specialty: row.specialty,
    photoUrl: row.photoUrl,
    rating: row.rating,
    sortOrder: row.sortOrder,
    status: normalizeStatus(row.status),
    anonymous: Boolean(row.anonymous),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function toAdmin(row: TestimonialRow): AdminTestimonial {
  return {
    id: row.id,
    name: row.name,
    text: row.text,
    level: row.level,
    organization: row.organization,
    specialty: row.specialty,
    photoUrl: row.photoUrl,
    rating: row.rating,
    sortOrder: row.sortOrder,
    visible: row.visible,
    status: normalizeStatus(row.status),
    anonymous: Boolean(row.anonymous),
    userId: row.userId,
    submitter: row.user ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Subtitle line under the name, e.g. "Second-year medical student, Rutgers NJMS". */
export function formatTestimonialRole(level: string, organization: string, specialty?: string | null): string {
  const parts = [level.trim(), organization.trim()].filter(Boolean)
  const base = parts.join(', ')
  if (specialty?.trim()) return base ? `${base} · ${specialty.trim()}` : specialty.trim()
  return base
}

export function formatTestimonialStatus(status: TestimonialStatus): string {
  if (status === 'pending') return 'Pending Approval'
  if (status === 'rejected') return 'Rejected'
  return 'Approved'
}

const withSubmitter = { user: { select: submitterSelect } } as const

export async function listVisibleTestimonials(): Promise<PublicTestimonial[]> {
  const rows = await prisma.testimonial.findMany({
    where: { visible: true, status: 'approved' },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  })
  return rows.map(toPublic)
}

export async function listAllTestimonials(): Promise<AdminTestimonial[]> {
  const rows = await prisma.testimonial.findMany({
    include: withSubmitter,
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  })
  return rows.map(toAdmin)
}

export async function listOwnTestimonials(userId: string): Promise<OwnTestimonial[]> {
  const rows = await prisma.testimonial.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  })
  return rows.map(toOwn)
}

export async function createTestimonial(input: TestimonialInput): Promise<AdminTestimonial> {
  const maxOrder = await prisma.testimonial.aggregate({ _max: { sortOrder: true } })
  const sortOrder = input.sortOrder ?? (maxOrder._max.sortOrder ?? -1) + 1

  const row = await prisma.testimonial.create({
    data: {
      name: input.name,
      text: input.text,
      level: input.level,
      organization: input.organization,
      specialty: input.specialty ?? null,
      photoUrl: input.photoUrl ?? null,
      rating: input.rating ?? null,
      visible: input.visible ?? true,
      anonymous: input.anonymous ?? false,
      status: 'approved',
      sortOrder,
    },
    include: withSubmitter,
  })
  return toAdmin(row)
}

export async function submitUserTestimonial(
  userId: string,
  input: UserTestimonialSubmitInput
): Promise<{ row: OwnTestimonial; duplicate: boolean }> {
  const recent = await prisma.testimonial.findFirst({
    where: {
      userId,
      text: input.text,
      name: input.name,
      level: input.level,
      organization: input.organization,
      createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    },
    orderBy: { createdAt: 'desc' },
  })
  if (recent) {
    return { row: toOwn(recent), duplicate: true }
  }

  const maxOrder = await prisma.testimonial.aggregate({ _max: { sortOrder: true } })
  const sortOrder = (maxOrder._max.sortOrder ?? -1) + 1

  const row = await prisma.testimonial.create({
    data: {
      name: input.name,
      text: input.text,
      level: input.level,
      organization: input.organization,
      specialty: null,
      photoUrl: null,
      rating: null,
      visible: false,
      anonymous: input.anonymous ?? false,
      status: 'pending',
      userId,
      sortOrder,
    },
  })
  return { row: toOwn(row), duplicate: false }
}

export async function updateOwnTestimonial(
  id: string,
  userId: string,
  input: UserTestimonialSubmitInput
): Promise<OwnTestimonial | null> {
  const existing = await prisma.testimonial.findFirst({ where: { id, userId } })
  if (!existing) return null

  const row = await prisma.testimonial.update({
    where: { id },
    data: {
      name: input.name,
      text: input.text,
      level: input.level,
      organization: input.organization,
      anonymous: input.anonymous ?? false,
      // Edits by the author always go back to review so unmoderated copy never goes live.
      status: 'pending',
      visible: false,
    },
  })
  return toOwn(row)
}

export async function deleteOwnTestimonial(id: string, userId: string): Promise<boolean> {
  const existing = await prisma.testimonial.findFirst({ where: { id, userId } })
  if (!existing) return false
  await prisma.testimonial.delete({ where: { id } })
  return true
}

export async function updateTestimonial(
  id: string,
  input: TestimonialAdminPatch
): Promise<AdminTestimonial | null> {
  const existing = await prisma.testimonial.findUnique({ where: { id } })
  if (!existing) return null

  const nextStatus = input.status !== undefined ? input.status : undefined
  let nextVisible = input.visible

  if (nextStatus === 'approved' && nextVisible === undefined) nextVisible = true
  if (nextStatus === 'rejected' && nextVisible === undefined) nextVisible = false
  if (nextStatus === 'pending') nextVisible = false

  const row = await prisma.testimonial.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.text !== undefined ? { text: input.text } : {}),
      ...(input.level !== undefined ? { level: input.level } : {}),
      ...(input.organization !== undefined ? { organization: input.organization } : {}),
      ...(input.specialty !== undefined ? { specialty: input.specialty && input.specialty.length > 0 ? input.specialty : null } : {}),
      ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl && input.photoUrl.length > 0 ? input.photoUrl : null } : {}),
      ...(input.rating !== undefined ? { rating: input.rating } : {}),
      ...(nextVisible !== undefined ? { visible: nextVisible } : {}),
      ...(input.anonymous !== undefined ? { anonymous: input.anonymous } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(nextStatus !== undefined ? { status: nextStatus } : {}),
    },
    include: withSubmitter,
  })
  return toAdmin(row)
}

export async function approveTestimonial(id: string): Promise<AdminTestimonial | null> {
  return updateTestimonial(id, { status: 'approved', visible: true })
}

export async function rejectTestimonial(id: string): Promise<AdminTestimonial | null> {
  return updateTestimonial(id, { status: 'rejected', visible: false })
}

export async function deleteTestimonial(id: string): Promise<boolean> {
  try {
    await prisma.testimonial.delete({ where: { id } })
    return true
  } catch {
    return false
  }
}

export async function reorderTestimonials(orderedIds: string[]): Promise<AdminTestimonial[]> {
  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.testimonial.update({
        where: { id },
        data: { sortOrder: index },
      })
    )
  )
  return listAllTestimonials()
}
