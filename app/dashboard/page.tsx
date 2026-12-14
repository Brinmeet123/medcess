import Link from 'next/link'
import { Check, Flame, Flag } from 'lucide-react'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prepareDailyCaseView } from '@/lib/dailyCase/actor'
import { unavailableDailyCase } from '@/lib/dailyCase/project'
import { utcDateKey } from '@/lib/calendar'
import { loadDashboard } from '@/lib/dashboardData'
import { loadEngagement, type EngagementView } from '@/lib/engagement'
import { levelMeter, RANK_DISCLAIMER } from '@/lib/xp'
import DailyCasePanel from '@/components/DailyCasePanel'
import { FreshAchievements, MasteryStars, MilestoneNote, RecentAchievementLinks, StreakCalendar } from '@/components/EngagementPanels'
import RankIcon from '@/components/RankIcon'

function portraitUrl(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.href
  } catch {
    return null
  }
}

function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  return letters || 'M'
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-black tabular-nums text-slate-900 dark:text-white">{value}</p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  )
}

type DashboardPageProps = {
  searchParams?: { daily?: string } | Promise<{ daily?: string }>
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login?callbackUrl=/dashboard')

  const params = await Promise.resolve(searchParams ?? {})
  let engagement: EngagementView | null = null
  try {
    engagement = await loadEngagement(session.user.id)
  } catch (error) {
    console.error('dashboard engagement:', error)
  }
  const data = await loadDashboard(session.user.id)
  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-slate-600">User profile not found.</p>
        <Link href="/login" className="mt-4 inline-block text-primary-700 hover:underline">
          Sign in
        </Link>
      </div>
    )
  }

  const portrait = portraitUrl(data.image)
  const meter = levelMeter(engagement?.lifetimeXp ?? data.lifetimeXp)
  const weeklyCompleted = Math.min(data.weeklyCount, data.weeklyGoal)
  const weeklyGoalMet = weeklyCompleted >= data.weeklyGoal
  const firstName = data.name.split(' ')[0]
  let dailyView
  try {
    dailyView = await prepareDailyCaseView(params.daily ?? null)
  } catch (error) {
    console.error('dashboard daily case:', error)
    dailyView = unavailableDailyCase(utcDateKey(), 'account')
    dailyView.message = 'The Daily Case is temporarily unavailable.'
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <section id="practice-progress" className="rounded-2xl border border-primary-200 bg-white p-4 shadow-sm dark:border-primary-400/25 dark:bg-medcess-dark-card sm:p-5">
        <div className="flex items-center gap-3">
          {portrait ? (
            <span
              aria-hidden="true"
              className="block h-12 w-12 shrink-0 rounded-xl bg-cover bg-center"
              style={{ backgroundImage: `url(${JSON.stringify(portrait)})` }}
            />
          ) : (
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-800 text-sm font-black text-white">
              {initials(data.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-primary-800 dark:text-primary-200">Welcome back, {firstName}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="flex items-center gap-1.5 text-lg font-black text-slate-900 dark:text-white">
                <RankIcon level={data.level} className="h-4 w-4 text-primary-700 dark:text-primary-300" />
                Level {meter.level} · {meter.rank}
              </h1>
              <p className="inline-flex items-center gap-1 text-sm font-bold text-slate-800 dark:text-slate-100">
                <Flame className="h-4 w-4 text-amber-600" aria-hidden="true" />
                {data.streakCurrent} day streak
              </p>
            </div>
          </div>
          <p className="shrink-0 text-sm font-black tabular-nums text-slate-900 dark:text-white">
            {meter.lifetimeXp.toLocaleString()} XP
          </p>
        </div>
        <div
          role="progressbar"
          aria-label={meter.maxed ? 'Highest rank' : `Progress to level ${meter.level + 1}`}
          aria-valuemin={0}
          aria-valuemax={meter.maxed ? 100 : meter.levelSpan}
          aria-valuenow={meter.maxed ? 100 : meter.earnedInLevel}
          className="mt-3 h-2 overflow-hidden rounded-full bg-primary-100 dark:bg-primary-900"
        >
          <div className="h-full rounded-full bg-primary-600 dark:bg-primary-400" style={{ width: `${meter.percent}%` }} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
          {meter.maxed ? (
            <p>Highest rank</p>
          ) : (
            <p>
              {meter.earnedInLevel.toLocaleString()}/{meter.levelSpan.toLocaleString()} XP · {meter.xpToNext.toLocaleString()} to level {meter.level + 1}
            </p>
          )}
          <p className="font-medium text-slate-500 dark:text-slate-400">{RANK_DISCLAIMER}</p>
        </div>
        {engagement && <StreakCalendar calendar={engagement.calendar} />}
        {engagement?.milestone ? <MilestoneNote days={engagement.milestone} /> : null}
      </section>
      {engagement && <FreshAchievements items={engagement.fresh} />}

      <div id="daily-case" className="mt-4 scroll-mt-20">
        <DailyCasePanel
          embedded
          initialView={dailyView}
          caseNumber={data.daily.caseNumber}
          streak={data.daily.streak}
        />
      </div>

      {data.resume && (
        <section className="mt-4 rounded-2xl border border-primary-200 bg-primary-50 p-4 dark:border-primary-400/30 dark:bg-primary-900/30">
          <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Continue learning</p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">{data.resume.title}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {data.resume.age ? `${data.resume.age}-year-old · ` : ''}
                {data.resume.chiefComplaint} · {data.resume.specialty}
              </p>
            </div>
            <Link href={`/scenarios/${data.resume.id}`} className="medcess-btn-primary min-h-11 text-sm">
              Continue case
            </Link>
          </div>
        </section>
      )}

      <section aria-label="Performance" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Cases completed" value={String(data.casesCompleted)} hint="Unique cases" />
        <Stat label="Correct diagnoses" value={String(data.correctDiagnoses)} hint="Exact diagnosis on the saved rubric" />
        <Stat
          label="Average score"
          value={
            data.averageScore == null
              ? '—'
              : data.averageScaled
                ? `${Math.round(data.averageScore)}/200`
                : String(Math.round(data.averageScore))
          }
          hint="Best score on each completed case"
        />
        <Stat
          label="Diagnostic accuracy"
          value={data.accuracy == null ? '—' : `${Math.round(data.accuracy * 100)}%`}
          hint="Verified correct diagnoses ÷ completed cases"
        />
        <Stat label="Total XP" value={data.lifetimeXp.toLocaleString()} />
        <Link href="/achievements" className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600">
          <Stat label="Achievements" value={String(engagement?.unlockedCount ?? data.achievements)} hint="Open the badge record" />
        </Link>
        <Stat label="Current streak" value={String(data.streakCurrent)} />
        <Stat label="Longest streak" value={String(data.streakLongest)} />
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Recommended next case</p>
          {data.recommended ? (
            <>
              <h2 className="medcess-display mt-2 text-xl text-slate-900 dark:text-white">{data.recommended.title}</h2>
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                {data.recommended.age ? `${data.recommended.age}-year-old · ` : ''}
                {data.recommended.chiefComplaint}
              </p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {data.recommended.specialty} · {data.recommended.difficulty} · {data.recommended.estimatedMinutes} min
              </p>
              <p className="mt-2 text-sm font-bold tabular-nums text-primary-800 dark:text-primary-200">
                Up to {data.recommended.potentialXp} XP
              </p>
              <Link href={`/scenarios/${data.recommended.id}`} className="medcess-btn-primary mt-4 min-h-11 text-sm">
                Start case
              </Link>
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Every current case is completed or already open. Replays still update your personal best.
            </p>
          )}
      </section>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="medcess-display flex items-center gap-2 text-base text-slate-900 dark:text-white">
            {weeklyGoalMet ? <Check className="h-4 w-4" aria-hidden="true" /> : <Flag className="h-4 w-4" aria-hidden="true" />}
            {weeklyGoalMet ? 'Weekly goal complete' : 'This week'}
          </h2>
          <p className="text-sm font-bold tabular-nums">
            {weeklyCompleted}/{data.weeklyGoal} activities
          </p>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden="true">
          {Array.from({ length: data.weeklyGoal }, (_, index) => (
            <span
              key={index}
              className={`h-2.5 flex-1 rounded-full ${index < weeklyCompleted ? 'bg-primary-600 dark:bg-primary-400' : 'bg-primary-100 dark:bg-primary-900'}`}
            />
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          A first-time case completion or a solved Daily Case counts. The goal resets Monday at midnight UTC.
        </p>
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <h2 className="medcess-display text-lg text-slate-900 dark:text-white">Recent activity</h2>
          {data.recent.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Complete a case to start your record.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-medcess-dark-border">
              {data.recent.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-slate-800 dark:text-slate-100">
                    {item.label}
                    <span className="ml-2 text-xs text-slate-500">{item.when}</span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-primary-800 dark:text-primary-200">+{item.amount}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="medcess-display text-lg text-slate-900 dark:text-white">Specialty progress</h2>
            <Link href="/journey" className="text-sm font-bold text-primary-800 hover:underline dark:text-primary-200">
              Specialty journey
            </Link>
          </div>
          {engagement && <RecentAchievementLinks items={engagement.achievements} />}
          <ul className="mt-3 max-h-80 space-y-3 overflow-auto pr-1">
            {data.specialties.map((specialty) => {
              const percent = specialty.total === 0 ? 0 : Math.round((specialty.completed / specialty.total) * 100)
              const stars = engagement?.specialties.find((item) => item.name === specialty.name)?.stars ?? 0
              return (
                <li key={specialty.name}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <Link href={`/journey?specialty=${encodeURIComponent(specialty.name)}`} className="font-semibold text-slate-800 hover:underline dark:text-slate-100">
                      {specialty.name}
                    </Link>
                    <span className="flex items-center gap-2 tabular-nums text-slate-500">
                      <MasteryStars stars={stars} />
                      {specialty.completed}/{specialty.total}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-primary-100 dark:bg-primary-900" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary-600" style={{ width: `${percent}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      {data.recentCases.length > 0 && (
        <section className="mt-6">
          <h2 className="medcess-display mb-3 text-lg text-slate-900 dark:text-white">Your cases</h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-medcess-dark-border dark:border-medcess-dark-border dark:bg-medcess-dark-card">
            {data.recentCases.map((item) => (
              <Link key={item.id} href={`/scenarios/${item.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50 dark:hover:bg-medcess-dark-muted">
                <span className="font-medium text-slate-900 dark:text-white">{item.title}</span>
                <span className="shrink-0 text-slate-500">
                  {item.label}
                  {item.detail ? ` · ${item.detail}` : ''}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Account</h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Username</dt>
            <dd className="font-medium text-slate-900 dark:text-white">@{data.username}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd className="font-medium text-slate-900 dark:text-white">{data.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Email updates</dt>
            <dd className="font-medium text-slate-900 dark:text-white">{data.subscribed ? 'Subscribed' : 'Opted out'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Saved vocabulary</dt>
            <dd className="font-medium text-slate-900 dark:text-white">{data.vocabCount} terms</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/scenarios" className="medcess-btn-primary min-h-11 text-sm">
            Open case library
          </Link>
          <Link href="/vocab" className="medcess-btn-secondary min-h-11 text-sm">
            Review vocabulary
          </Link>
        </div>
      </section>
    </div>
  )
}
