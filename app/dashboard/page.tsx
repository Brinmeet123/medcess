import Link from 'next/link'
import { Check, Flag } from 'lucide-react'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { scoreToLevel } from '@/lib/scoring'
import { scenarios } from '@/data/scenarios'
import { orderWithFreeCasesFirst } from '@/lib/caseAccess'
import { countDistinctCompletedScenarios, getScenarioSummariesForUser } from '@/lib/scenarioMastery'
import { getPracticeSnapshot } from '@/lib/xpLedger'
import PracticeXpProgress from '@/components/PracticeXpProgress'

function performanceLevelFromCompleted(avgScore: number, completedCount: number): string {
  if (completedCount === 0) return 'Building foundation'
  return scoreToLevel(avgScore)
}

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user?.id) {
    redirect('/login?callbackUrl=/dashboard')
  }

  const scenarioIds = scenarios.map((s) => s.id)
  const { free: freeScenarios, locked: lockedScenarios } = orderWithFreeCasesFirst(scenarios)
  const orderedForDashboard = [...freeScenarios, ...lockedScenarios]

  const [user, scenariosCompleted, summaries, practice] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        _count: { select: { vocab: true } },
      },
    }),
    countDistinctCompletedScenarios(session.user.id),
    getScenarioSummariesForUser(session.user.id, scenarioIds),
    getPracticeSnapshot(session.user.id),
  ])

  const completedSummaries = scenarioIds
    .map((id) => summaries.get(id)!)
    .filter((s) => s.displayStatus === 'completed')
  const avgScore =
    completedSummaries.length > 0
      ? completedSummaries.reduce((acc, s) => acc + (s.bestScore ?? 0), 0) / completedSummaries.length
      : 0

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <p className="text-slate-600">User profile not found.</p>
        <Link href="/login" className="text-primary-700 hover:underline mt-4 inline-block">
          Sign in
        </Link>
      </div>
    )
  }

  const weeklyCompleted = Math.min(practice.weeklyCount, practice.weeklyGoal)
  const weeklyGoalMet = weeklyCompleted === practice.weeklyGoal

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="medcess-display mb-2 text-3xl text-slate-900 dark:text-white">Your progress</h1>
      <p className="mb-6 text-slate-600 dark:text-slate-300">Jump back into a case or check how far you’ve come.</p>

      <section id="practice-progress" aria-label="Practice progress" className="mb-6 scroll-mt-20 grid gap-3 sm:grid-cols-[3fr_2fr]">
        <PracticeXpProgress lifetimeXp={practice.lifetimeXp} />
        <div className="rounded-2xl bg-white p-4 ring-1 ring-inset ring-slate-200 dark:bg-medcess-dark-card dark:ring-medcess-dark-border sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2 className="medcess-display flex items-center gap-2 text-base text-primary-900 dark:text-primary-100">
              {weeklyGoalMet ? (
                <Check aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Flag aria-hidden="true" className="h-4 w-4" />
              )}
              {weeklyGoalMet ? 'Weekly goal complete!' : 'Weekly goal'}
            </h2>
            <p className="text-sm font-bold tabular-nums text-primary-900 dark:text-primary-100">
              {weeklyCompleted}/{practice.weeklyGoal} activities
            </p>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {Array.from({ length: practice.weeklyGoal }, (_, index) => (
              <span
                key={index}
                className={`h-2.5 flex-1 rounded-full ${index < weeklyCompleted
                  ? 'bg-primary-600 dark:bg-primary-400'
                  : 'bg-primary-100 dark:bg-primary-900'
                }`}
              />
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Daily Cases and first-time case completions count. Resets Monday at midnight UTC.
          </p>
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-primary-200 bg-white p-6 shadow-sm dark:border-primary-400/25">
          <h2 className="mb-4 text-sm font-black uppercase tracking-wide text-primary-800 dark:text-primary-200">Profile</h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-slate-500">Name</dt>
              <dd className="text-slate-900 font-medium">{user.name ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Username</dt>
              <dd className="text-slate-900 font-medium">@{user.username}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="text-slate-900 font-medium">{user.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email updates</dt>
              <dd className="text-slate-900 font-medium">{user.subscribed ? 'Subscribed' : 'Opted out'}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-primary-200 bg-white p-6 shadow-sm dark:border-primary-400/25">
          <h2 className="mb-4 text-sm font-black uppercase tracking-wide text-primary-800 dark:text-primary-200">Performance</h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-slate-500">Total score</dt>
              <dd className="text-3xl font-bold text-slate-900">{user.totalScore}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Performance level</dt>
              <dd className="text-slate-900 font-medium">
                {performanceLevelFromCompleted(avgScore, scenariosCompleted)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Scenarios completed</dt>
              <dd className="text-slate-900 font-medium">{scenariosCompleted}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Saved vocabulary</dt>
              <dd className="text-slate-900 font-medium">{user._count.vocab} terms</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="mt-10">
        <h2 className="medcess-display mb-4 text-xl text-primary-800 dark:text-primary-200">Scenario progress</h2>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
          {orderedForDashboard.map((s) => {
            const sum = summaries.get(s.id)!
            let label = 'Not started'
            let detail = ''
            if (sum.displayStatus === 'in_progress') {
              label = 'In progress'
              detail = [
                sum.bestScore != null ? `Best ${sum.bestScore}` : '',
                sum.lastAttemptScore != null ? `Last ${sum.lastAttemptScore}` : '',
              ]
                .filter(Boolean)
                .join(' · ')
            } else if (sum.displayStatus === 'completed') {
              label = 'Done'
              detail = [
                sum.bestScore != null ? `Best ${sum.bestScore}` : '',
                sum.lastAttemptScore != null ? `Last ${sum.lastAttemptScore}` : '',
              ]
                .filter(Boolean)
                .join(' · ')
            }
            return (
              <Link
                key={s.id}
                href={`/scenarios/${s.id}`}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50 transition text-sm"
              >
                <span className="font-medium text-slate-900">{s.title}</span>
                <span className="shrink-0 text-slate-600 tabular-nums">
                  <span className="mr-2">{label}</span>
                  {detail ? <span className="text-slate-500">{detail}</span> : null}
                </span>
              </Link>
            )
          })}
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/scenarios"
          className="btn-press inline-flex items-center rounded-lg bg-primary-700 text-white px-5 py-2.5 text-sm font-semibold hover:bg-primary-800 transition"
        >
          Open case library
        </Link>
        <Link href="/vocab" className="btn-press inline-flex items-center rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition">
          Review vocabulary
        </Link>
      </div>
    </div>
  )
}
