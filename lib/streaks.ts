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
