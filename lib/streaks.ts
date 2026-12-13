import { isUtcDateKey } from '@/lib/calendar'

export type CalendarStreak = {
  current: number
  longest: number
  lastDate: string | null
}

/** Whole UTC days from `earlier` to `later`. */
export function utcDaysBetween(earlier: string, later: string): number {
  const [ay, am, ad] = earlier.split('-').map(Number)
  const [by, bm, bd] = later.split('-').map(Number)
  const ms = Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)
  return Math.round(ms / 86_400_000)
}

/**
 * Current streak stays alive through the end of the next UTC day.
 * A missed day resets the current run and leaves the longest run in place.
 * Duplicate dates count once. XP is not involved.
 */
export function calendarStreak(dates: string[], today: string): CalendarStreak {
  const unique = [...new Set(dates.filter((date) => isUtcDateKey(date)))].sort()
  if (!isUtcDateKey(today) || unique.length === 0) {
    return { current: 0, longest: 0, lastDate: unique.length ? unique[unique.length - 1] : null }
  }

  let longest = 1
  let run = 1
  for (let index = 1; index < unique.length; index += 1) {
    const gap = utcDaysBetween(unique[index - 1], unique[index])
    if (gap === 1) {
      run += 1
      longest = Math.max(longest, run)
    } else if (gap > 1) {
      run = 1
    }
  }

  const lastDate = unique[unique.length - 1]
  const sinceLast = utcDaysBetween(lastDate, today)
  if (sinceLast < 0 || sinceLast > 1) {
    return { current: 0, longest, lastDate }
  }

  let current = 1
  for (let index = unique.length - 1; index > 0; index -= 1) {
    if (utcDaysBetween(unique[index - 1], unique[index]) !== 1) break
    current += 1
  }
  return { current, longest, lastDate }
}

export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 365] as const

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** The milestone reached today, when the current run lands on one exactly. */
export function streakMilestone(current: number): number | null {
  return STREAK_MILESTONES.includes(current as (typeof STREAK_MILESTONES)[number]) ? current : null
}

export type ActivityDay = {
  date: string
  active: boolean
  weekday: string
}

/** The `days` UTC dates ending today, marked when that date is in `dates`. */
export function activityCalendar(dates: string[], today: string, days = 7): ActivityDay[] {
  if (!isUtcDateKey(today) || days <= 0) return []
  const active = new Set(dates.filter((date) => isUtcDateKey(date)))
  const [year, month, day] = today.split('-').map(Number)
  const end = Date.UTC(year, month - 1, day)
  const cells: ActivityDay[] = []
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(end - offset * 86_400_000)
    const key = date.toISOString().slice(0, 10)
    cells.push({ date: key, active: active.has(key), weekday: WEEKDAYS[date.getUTCDay()] })
  }
  return cells
}
