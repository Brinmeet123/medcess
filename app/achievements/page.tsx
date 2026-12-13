import Link from 'next/link'
import { redirect } from 'next/navigation'
import AchievementIcon, { rarityClass, rarityLabelClass } from '@/components/AchievementIcon'
import { DailyStatsCard, MissionBoard } from '@/components/EngagementPanels'
import { auth } from '@/lib/auth'
import type { AchievementCategory } from '@/lib/achievements'
import { loadEngagement } from '@/lib/engagement'

const FILTERS: { id: 'all' | AchievementCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'cases', label: 'Cases' },
  { id: 'diagnosis', label: 'Diagnosis' },
  { id: 'streak', label: 'Streaks' },
  { id: 'specialty', label: 'Specialties' },
  { id: 'progression', label: 'Progression' },
  { id: 'daily', label: 'Daily Case' },
]

type AchievementsPageProps = {
  searchParams?: { category?: string } | Promise<{ category?: string }>
}

export default async function AchievementsPage({ searchParams }: AchievementsPageProps) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login?callbackUrl=/achievements')
  const params = await Promise.resolve(searchParams ?? {})
  const category = FILTERS.some((filter) => filter.id === params.category) ? params.category : 'all'
  const engagement = await loadEngagement(session.user.id)
  const items = engagement.achievements.filter((item) => category === 'all' || item.category === category)

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Practice record</p>
          <h1 className="medcess-display text-3xl text-slate-900 dark:text-white">Achievements</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {engagement.unlockedCount} unlocked. Locked badges stay visible so the next step is clear.
          </p>
        </div>
        <Link href="/dashboard" className="text-sm font-bold text-primary-800 hover:underline dark:text-primary-200">
          Back to dashboard
        </Link>
      </div>
      <DailyStatsCard daily={engagement.daily} />
      {engagement.missions.length > 0 && <MissionBoard missions={engagement.missions} />}
      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Link
            key={filter.id}
            href={filter.id === 'all' ? '/achievements' : `/achievements?category=${filter.id}`}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${
              category === filter.id
                ? 'bg-primary-600 text-white'
                : 'bg-slate-100 text-slate-700 dark:bg-medcess-dark-muted dark:text-slate-100'
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {items.map((item) => {
          const unlocked = Boolean(item.unlockedAt)
          const percent = item.target === 0 ? 0 : Math.min(100, Math.round((item.progress / item.target) * 100))
          return (
            <li
              key={item.id}
              className={`rounded-2xl border p-4 ${
                unlocked
                  ? rarityClass(item.rarity)
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-medcess-dark-border dark:bg-medcess-dark-muted dark:text-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <AchievementIcon name={item.icon} className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-black">{item.title}</h2>
                    <p className={`text-[11px] font-bold uppercase tracking-wide ${unlocked ? rarityLabelClass(item.rarity) : 'text-slate-500 dark:text-slate-400'}`}>
                      {item.rarity}
                    </p>
                  </div>
                  <p className="mt-1 text-sm">{item.description}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/15" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary-600 dark:bg-primary-300" style={{ width: `${percent}%` }} />
                  </div>
                  <p className="mt-1 text-xs font-semibold tabular-nums">
                    {item.progress}/{item.target}
                    {unlocked && item.unlockedAt
                      ? ` · ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(item.unlockedAt)}`
                      : ''}
                  </p>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
