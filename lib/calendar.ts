/**
 * Calendar rules shared by the Daily Case and the weekly practice goal.
 *
 * - A day is the UTC calendar date, `YYYY-MM-DD`. It changes at 00:00:00.000Z.
 * - A week starts Monday 00:00:00.000Z and ends at the next Monday (exclusive).
 *   Sunday UTC still belongs to the week that started the previous Monday.
 *
 * Use these helpers everywhere a day or week is assigned. Do not use the
 * server's local timezone.
 */

export function utcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

export function isUtcDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1, day))
  return utcDateKey(utc) === value
}

export function formatUtcDateLabel(isoDate: string): string {
  if (!isUtcDateKey(isoDate)) return isoDate
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/** Monday 00:00 UTC through the following Monday 00:00 UTC. */
export function utcWeekRange(date: Date = new Date()): { start: Date; end: Date } {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const weekday = start.getUTCDay()
  const daysSinceMonday = weekday === 0 ? 6 : weekday - 1
  start.setUTCDate(start.getUTCDate() - daysSinceMonday)
  const end = new Date(start)
  end.setUTCDate(start.getUTCDate() + 7)
  return { start, end }
}

/** First of the UTC month through the first of the next month. */
export function utcMonthRange(date: Date = new Date()): { start: Date; end: Date } {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
  return { start, end }
}

export function isInUtcWeek(earnedAt: Date, range: { start: Date; end: Date }): boolean {
  const time = earnedAt.getTime()
  return time >= range.start.getTime() && time < range.end.getTime()
}
