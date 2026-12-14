import Link from 'next/link'
import { Check, Star } from 'lucide-react'
import AchievementIcon, { rarityClass } from '@/components/AchievementIcon'
import RewardConfetti from '@/components/RewardConfetti'
import { celebrationConfetti } from '@/lib/rewardMotion'
import DailyResetCountdown from '@/components/DailyResetCountdown'
import type { AchievementStatus } from '@/lib/achievements'
import type { EngagementView } from '@/lib/engagement'

export function StreakCalendar({ calendar }: { calendar: EngagementView['calendar'] }) {
  return (
    <ol className="mt-3 grid grid-cols-7 gap-1.5">
      {calendar.map((day) => (
        <li key={day.date} className="text-center">
          <p className="text-[10px] font-bold uppercase text-slate-500">{day.weekday}</p>
          <p
            className={`mt-1 grid h-8 place-items-center rounded-lg text-xs font-bold tabular-nums ${
              day.active
                ? 'bg-primary-600 text-white dark:bg-primary-500'
                : 'bg-slate-100 text-slate-500 dark:bg-primary-950 dark:text-slate-400'
            }`}
          >
            {Number(day.date.slice(-2))}
          </p>
        </li>
      ))}
    </ol>
  )
}

export function MilestoneNote({ days }: { days: number }) {
  return (
    <p className="mt-3 rounded-xl bg-primary-50 px-3 py-2 text-sm font-semibold text-primary-900 motion-safe:animate-fade-in dark:bg-primary-900/40 dark:text-primary-50" role="status">
      {days}-day streak. Showing up is the whole goal.
    </p>
  )
}

export function FreshAchievements({ items }: { items: AchievementStatus[] }) {
  if (items.length === 0) return null
  const celebrate = celebrationConfetti({ leveledUp: false, rarities: items.map((item) => item.rarity) })
  return (
    <section className="relative mt-4 overflow-hidden rounded-2xl border border-primary-200 bg-white p-4 dark:border-primary-400/30 dark:bg-medcess-dark-card" aria-label="New achievements">
      {celebrate && <RewardConfetti />}
      <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Achievement unlocked</p>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 motion-safe:animate-fade-in ${rarityClass(item.rarity)}`}>
            <AchievementIcon name={item.icon} className="h-5 w-5 shrink-0" />
            <span>
              <span className="block text-sm font-black">{item.title}</span>
              <span className="block text-xs opacity-80">{item.description}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function MissionBoard({ missions }: { missions: EngagementView['missions'] }) {
  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card sm:p-5">
      <h2 className="medcess-display text-lg text-slate-900 dark:text-white">Missions</h2>
      <ul className="mt-3 grid gap-3 lg:grid-cols-2">
        {missions.map((mission) => {
          const percent = mission.target === 0 ? 0 : Math.min(100, Math.round((mission.progress / mission.target) * 100))
          return (
            <li key={mission.activityKey} className="rounded-xl border border-slate-200 p-3 dark:border-medcess-dark-border">
              <div className="flex items-start justify-between gap-3">
                <p className={`text-sm font-bold text-slate-900 dark:text-white ${mission.justAwarded ? 'motion-safe:animate-star-in' : ''}`}>
                  {mission.complete ? <Check className="mr-1 inline h-4 w-4 text-emerald-600" aria-hidden="true" /> : null}
                  {mission.description}
                </p>
                <p className="shrink-0 text-xs font-bold tabular-nums text-primary-800 dark:text-primary-200">{mission.xp} XP</p>
              </div>
              <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">{mission.period}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-primary-100 dark:bg-white/15" aria-hidden="true">
                <div className="h-full rounded-full bg-primary-600 dark:bg-primary-300" style={{ width: `${percent}%` }} />
              </div>
              <p className="mt-1 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {mission.progress}/{mission.target}
                {mission.complete ? ' · complete' : ''}
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function DailyStatsCard({ daily }: { daily: EngagementView['daily'] }) {
  const peak = Math.max(1, ...daily.distribution)
  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="medcess-display text-lg text-slate-900 dark:text-white">Daily Case record</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {daily.solved} solved · {daily.attempted} played
            {daily.winPercent == null ? '' : ` · ${daily.winPercent}% solved`}
          </p>
        </div>
        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
          {daily.currentStreak}-day streak · longest {daily.longestStreak}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-5 gap-2" aria-label="Guess distribution">
        {daily.distribution.map((count, index) => (
          <div key={index} className="text-center">
            <div className="flex h-24 items-end justify-center rounded-lg border border-primary-200 bg-primary-100 px-1.5 dark:border-primary-400/35 dark:bg-primary-800">
              <div
                className="w-full rounded-md bg-primary-600 dark:bg-primary-300"
                style={{ height: count === 0 ? '0%' : `${Math.max(16, Math.round((count / peak) * 100))}%` }}
              />
            </div>
            <p className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-200">{index + 1}</p>
            <p className="text-[11px] tabular-nums text-slate-500">{count}</p>
          </div>
        ))}
      </div>
      {daily.recent.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {daily.recent.map((row) => (
            <li key={row.puzzleDate} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-medcess-dark-muted dark:text-slate-100">
              {row.puzzleDate.slice(5)} · {row.solved ? `Solved in ${row.guessCount}` : 'Not solved'}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        <DailyResetCountdown resetsAt={daily.resetsAt} />
      </div>
    </section>
  )
}

export function MasteryStars({ stars }: { stars: number }) {
  return (
    <p className="inline-flex items-center gap-0.5" aria-label={`${stars} of 5 mastery stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star key={index} className={`h-3.5 w-3.5 ${index < stars ? 'fill-amber-400 text-amber-500' : 'text-slate-300 dark:text-slate-600'}`} />
      ))}
    </p>
  )
}

export function RecentAchievementLinks({ items }: { items: AchievementStatus[] }) {
  const recent = items
    .filter((item) => item.unlockedAt)
    .sort((a, b) => (b.unlockedAt?.getTime() ?? 0) - (a.unlockedAt?.getTime() ?? 0))
    .slice(0, 3)
  if (recent.length === 0) return null
  return (
    <ul className="mt-3 space-y-2">
      {recent.map((item) => (
        <li key={item.id}>
          <Link href="/achievements" className="flex items-center gap-2 text-sm font-semibold text-slate-800 hover:underline dark:text-slate-100">
            <AchievementIcon name={item.icon} className="h-4 w-4 text-primary-700 dark:text-primary-300" />
            {item.title}
          </Link>
        </li>
      ))}
    </ul>
  )
}
