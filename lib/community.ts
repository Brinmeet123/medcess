/**
 * Privacy and ranking rules for leaderboards and profiles.
 * Public surfaces use the chosen public name or @username. They never use the account name.
 */

import { utcMonthRange, utcWeekRange } from '@/lib/calendar'

export const LEADERBOARD_PAGE_SIZE = 20
export const FEATURED_LIMIT = 3

const PUBLIC_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9 .'-]{0,30}[A-Za-z0-9])?$/

export type ProfileVisibility = 'private' | 'public'
export type LeaderboardBoard = 'xp' | 'cases' | 'daily'
export type LeaderboardPeriod = 'week' | 'month' | 'all'

export type Rankable = {
  score: number
  reachedAt: number
  username: string
}

export function publicLabel(user: { username: string; publicName: string | null }): string {
  const name = user.publicName?.trim() ?? ''
  if (name.length > 0) return name
  return `@${user.username}`
}

export function validatePublicName(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.includes('@') || !PUBLIC_NAME.test(trimmed)) return null
  return trimmed
}

export function canViewProfile(input: {
  visibility: string
  viewerId: string | null
  ownerId: string
}): boolean {
  if (input.viewerId && input.viewerId === input.ownerId) return true
  return input.visibility === 'public'
}

export function rankRows<T extends Rankable>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.reachedAt !== b.reachedAt) return a.reachedAt - b.reachedAt
    return a.username.localeCompare(b.username)
  })
  let rank = 0
  let previous: { score: number; reachedAt: number } | null = null
  return sorted.map((row, index) => {
    if (!previous || previous.score !== row.score || previous.reachedAt !== row.reachedAt) {
      rank = index + 1
      previous = row
    }
    return { ...row, rank }
  })
}

export function leaderboardPeriod(period: LeaderboardPeriod, now: Date): { start: Date | null; end: Date | null } {
  if (period === 'week') return utcWeekRange(now)
  if (period === 'month') return utcMonthRange(now)
  return { start: null, end: null }
}

export function parseBoard(value: string | undefined): LeaderboardBoard {
  if (value === 'cases' || value === 'daily') return value
  return 'xp'
}

export function parsePeriod(value: string | undefined): LeaderboardPeriod {
  if (value === 'month' || value === 'all') return value
  return 'week'
}

export function parsePage(value: string | undefined): number {
  const page = Number(value)
  if (!Number.isInteger(page) || page < 1) return 1
  return page
}

export { initialsFromUsername } from './avatars'
