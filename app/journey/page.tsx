import Link from 'next/link'
import { redirect } from 'next/navigation'
import { scenarios } from '@/data/scenarios'
import { MasteryStars } from '@/components/EngagementPanels'
import RankIcon from '@/components/RankIcon'
import { auth } from '@/lib/auth'
import { loadEngagement } from '@/lib/engagement'
import { percentFromPoints, performanceStars } from '@/lib/performanceStars'
import { getScenarioSummariesForUser } from '@/lib/scenarioMastery'
import { maxListedCaseXp, RANK_DISCLAIMER } from '@/lib/xp'

type JourneyPageProps = {
  searchParams?: { specialty?: string; status?: string; difficulty?: string } | Promise<{ specialty?: string; status?: string; difficulty?: string }>
}

const STATUSES = ['all', 'not_started', 'in_progress', 'completed'] as const
const DIFFICULTIES = ['all', 'Beginner', 'Intermediate', 'Advanced'] as const

export default async function JourneyPage({ searchParams }: JourneyPageProps) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login?callbackUrl=/journey')
  const params = await Promise.resolve(searchParams ?? {})
  const [engagement, summaries] = await Promise.all([
    loadEngagement(session.user.id),
    getScenarioSummariesForUser(session.user.id, scenarios.map((scenario) => scenario.id)),
  ])
  const selected = engagement.specialties.find((specialty) => specialty.name === params.specialty) ?? null
  const status = STATUSES.includes(params.status as (typeof STATUSES)[number]) ? params.status : 'all'
  const difficulty = DIFFICULTIES.includes(params.difficulty as (typeof DIFFICULTIES)[number]) ? params.difficulty : 'all'
  const results = new Map(engagement.cases.map((item) => [item.scenarioId, item]))

  const cases = selected
    ? scenarios
        .filter((scenario) => scenario.specialty === selected.name)
        .filter((scenario) => difficulty === 'all' || scenario.difficulty === difficulty)
        .filter((scenario) => {
          const summary = summaries.get(scenario.id)
          const display = summary?.displayStatus ?? 'not_started'
          return status === 'all' || display === status
        })
        .map((scenario) => {
          const summary = summaries.get(scenario.id)
          const result = results.get(scenario.id)
          const percent = summary?.bestScore == null ? null : percentFromPoints(summary.bestScore, summary.bestOutOf)
          return {
            id: scenario.id,
            title: scenario.title,
            difficulty: scenario.difficulty,
            minutes: scenario.estimatedMinutes,
            complaint: scenario.patientPersona.chiefComplaint,
            age: scenario.patientPersona.age,
            status: summary?.displayStatus ?? 'not_started',
            best: summary?.bestScore ?? null,
            outOf: summary?.bestOutOf ?? null,
            correct: result?.correct ?? false,
            stars: percent == null ? null : performanceStars(percent),
            potentialXp: maxListedCaseXp(scenario.difficulty),
          }
        })
    : []

  const continueCase = selected
    ? scenarios.find((scenario) => scenario.specialty === selected.name && summaries.get(scenario.id)?.displayStatus === 'in_progress') ??
      scenarios.find((scenario) => scenario.specialty === selected.name && (summaries.get(scenario.id)?.displayStatus ?? 'not_started') === 'not_started') ??
      scenarios.find((scenario) => scenario.specialty === selected.name)
    : null

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Career path</p>
          <h1 className="medcess-display text-3xl text-slate-900 dark:text-white">Specialty journey</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{RANK_DISCLAIMER} Every case stays open.</p>
        </div>
        <Link href="/dashboard" className="text-sm font-bold text-primary-800 hover:underline dark:text-primary-200">
          Back to dashboard
        </Link>
      </div>

      <ol className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {engagement.ranks.map((rank) => (
          <li
            key={rank.level}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
              rank.state === 'current'
                ? 'border-primary-500 bg-primary-50 font-black text-primary-950 dark:bg-primary-900/40 dark:text-white'
                : rank.state === 'done'
                  ? 'border-slate-200 text-slate-700 dark:border-medcess-dark-border dark:text-slate-200'
                  : 'border-slate-200 text-slate-400 dark:border-medcess-dark-border dark:text-slate-500'
            }`}
          >
            <RankIcon level={rank.level} className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">
              Level {rank.level} · {rank.title}
            </span>
            <span className="tabular-nums">{rank.minXp.toLocaleString()} XP</span>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {engagement.specialties.map((specialty) => (
          <Link
            key={specialty.name}
            href={`/journey?specialty=${encodeURIComponent(specialty.name)}`}
            className={`rounded-2xl border p-4 ${
              selected?.name === specialty.name
                ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                : 'border-slate-200 bg-white dark:border-medcess-dark-border dark:bg-medcess-dark-card'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-black text-slate-900 dark:text-white">{specialty.name}</h2>
              <MasteryStars stars={specialty.stars} />
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {specialty.completed}/{specialty.total} cases · {specialty.correct} correct
              {specialty.averagePercent == null ? '' : ` · avg ${specialty.averagePercent}%`}
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-primary-100 dark:bg-primary-900" aria-hidden="true">
              <div className="h-full rounded-full bg-primary-600" style={{ width: `${specialty.completionPercent}%` }} />
            </div>
          </Link>
        ))}
      </div>

      {selected && (
        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="medcess-display text-2xl text-slate-900 dark:text-white">{selected.name}</h2>
            {continueCase && (
              <Link href={`/scenarios/${continueCase.id}`} className="medcess-btn-primary min-h-11 text-sm">
                Continue learning
              </Link>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-sm font-bold">
            {STATUSES.map((value) => (
              <Link
                key={value}
                href={filterHref(selected.name, value, difficulty ?? 'all')}
                className={`rounded-full px-3 py-1 ${status === value ? 'bg-primary-700 text-white' : 'bg-slate-100 text-slate-700 dark:bg-primary-950 dark:text-slate-200'}`}
              >
                {value === 'all' ? 'All statuses' : value === 'not_started' ? 'Not started' : value === 'in_progress' ? 'In progress' : 'Completed'}
              </Link>
            ))}
            {DIFFICULTIES.map((value) => (
              <Link
                key={value}
                href={filterHref(selected.name, status ?? 'all', value)}
                className={`rounded-full px-3 py-1 ${difficulty === value ? 'bg-primary-700 text-white' : 'bg-slate-100 text-slate-700 dark:bg-primary-950 dark:text-slate-200'}`}
              >
                {value === 'all' ? 'All levels' : value}
              </Link>
            ))}
          </div>
          <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-medcess-dark-border dark:border-medcess-dark-border dark:bg-medcess-dark-card">
            {cases.length === 0 ? (
              <li className="px-4 py-6 text-sm text-slate-600 dark:text-slate-300">No cases match these filters.</li>
            ) : (
              cases.map((item) => (
                <li key={item.id}>
                  <Link href={`/scenarios/${item.id}`} className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-medcess-dark-muted">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-black text-slate-900 dark:text-white">{item.title}</h3>
                      <p className="text-xs font-bold uppercase text-slate-500">
                        {item.status === 'not_started' ? 'Not started' : item.status === 'in_progress' ? 'In progress' : 'Completed'}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {item.age ? `${item.age}-year-old · ` : ''}
                      {item.complaint}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-500">
                      {item.difficulty} · {item.minutes} min
                      {item.best == null ? ` · Up to ${item.potentialXp} XP` : ` · Best ${item.best}${item.outOf ? `/${item.outOf}` : ''}`}
                      {item.status === 'completed' ? ` · ${item.correct ? 'Correct diagnosis' : 'Diagnosis not exact'}` : ''}
                      {item.stars == null ? '' : ` · ${item.stars} performance star${item.stars === 1 ? '' : 's'}`}
                    </p>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </section>
      )}
    </div>
  )
}

function filterHref(specialty: string, status: string, difficulty: string): string {
  const params = new URLSearchParams({ specialty })
  if (status !== 'all') params.set('status', status)
  if (difficulty !== 'all') params.set('difficulty', difficulty)
  return `/journey?${params.toString()}`
}
