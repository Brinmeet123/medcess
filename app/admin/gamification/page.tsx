import { redirect } from 'next/navigation'
import AdminLinks from '@/components/admin/AdminLinks'
import { CatalogToggle, ProfileResetForm, XpAdjustForm } from '@/components/admin/GamificationControls'
import { isAdminUser } from '@/lib/ai/admin'
import { loadAdminOverview, RANKS, XP_CONFIG } from '@/lib/adminGamification'
import { evaluateAchievements } from '@/lib/achievements'
import { missionTemplateIndex } from '@/lib/missions'
import { scenarios } from '@/data/scenarios'

export const dynamic = 'force-dynamic'

type Props = {
  searchParams?: { error?: string; notice?: string } | Promise<{ error?: string; notice?: string }>
}

export default async function AdminGamificationPage({ searchParams }: Props) {
  if (!(await isAdminUser())) redirect('/')
  const params = await Promise.resolve(searchParams ?? {})
  const overview = await loadAdminOverview()
  const totals = new Map<string, number>()
  for (const scenario of scenarios) totals.set(scenario.specialty, (totals.get(scenario.specialty) ?? 0) + 1)
  const achievements = evaluateAchievements({
    attempts: [],
    dailies: [],
    xp: [],
    specialties: [...totals.entries()].map(([name, total]) => ({ name, total })),
  })
  const disabledAchievements = new Set(overview.disabledAchievementIds)
  const disabledMissions = new Set(overview.disabledMissionIds)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <AdminLinks current="/admin/gamification" />
      <h1 className="medcess-display text-3xl text-primary-900 dark:text-white">Gamification</h1>
      <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
        Counts come from saved attempts, Daily Cases, and the XP ledger. Reward amounts and rank thresholds stay in the application configuration so existing awards do not change.
      </p>
      {params.error ? <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{params.error}</p> : null}
      {params.notice ? <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{params.notice}</p> : null}

      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Registered users', overview.users],
          ['Active today', overview.activeDay],
          ['Active 7 days', overview.activeWeek],
          ['Active 30 days', overview.activeMonth],
          ['Case completions', overview.completions],
          ['Average saved score', overview.averageScore ?? '—'],
          ['Daily Case attempts', overview.dailyParticipation],
          ['Daily Cases solved', overview.dailySolved],
          ['Return rate', overview.retentionPercent == null ? '—' : `${overview.retentionPercent}%`],
          ['Mission awards', overview.missionAwards],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{value}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <h2 className="text-lg font-black">Popular specialties</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {overview.specialties.length === 0 ? <li className="text-slate-500">No completed cases yet.</li> : null}
            {overview.specialties.map((row) => (
              <li key={row.name} className="flex justify-between gap-3">
                <span>{row.name}</span>
                <span className="tabular-nums font-bold">{row.completions}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <h2 className="text-lg font-black">Level distribution</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {overview.levels.filter((row) => row.count > 0).map((row) => (
              <li key={row.level} className="flex justify-between gap-3">
                <span>Level {row.level} · {row.title}</span>
                <span className="tabular-nums font-bold">{row.count}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <h2 className="text-lg font-black">XP rewards and ranks</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">These are the live amounts. An account correction uses the adjustment form below and is stored in the audit log.</p>
        <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
          <li>First completion: {XP_CONFIG.firstCompletion}</li>
          <li>Correct diagnosis: {XP_CONFIG.correctDiagnosis}</li>
          <li>Medium case: {XP_CONFIG.mediumCase}</li>
          <li>Hard case: {XP_CONFIG.hardCase}</li>
          <li>Daily Case solved: {XP_CONFIG.dailySuccess}</li>
          <li>Perfect score: {XP_CONFIG.perfectScore}</li>
          <li>First case of the day: {XP_CONFIG.firstCaseOfDay}</li>
          <li>Guided reasoning question: {XP_CONFIG.guidedReasoningQuestion}</li>
        </ul>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {RANKS[0].title} at {RANKS[0].minXp} XP through {RANKS[RANKS.length - 1].title} at {RANKS[RANKS.length - 1].minXp.toLocaleString()} XP. Ranks are fictional educational titles.
        </p>
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <h2 className="text-lg font-black">Adjust XP</h2>
        <p className="mt-1 mb-3 text-sm text-slate-600 dark:text-slate-300">Each change needs a reason and is one ledger row. It cannot be applied twice for the same audit entry.</p>
        <XpAdjustForm />
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <h2 className="text-lg font-black">Public profiles</h2>
        <p className="mt-1 mb-3 text-sm text-slate-600 dark:text-slate-300">Clears the public name, hides the avatar and join date, and removes the account from public boards. The login username stays so the person can still sign in.</p>
        <ProfileResetForm />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <h2 className="text-lg font-black">Achievements</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600 dark:text-slate-300">Disabling stops new unlocks. Badges already stored stay on the account.</p>
          <CatalogToggle
            kind="achievement"
            items={achievements.map((item) => ({
              id: item.id,
              label: item.title,
              enabled: !disabledAchievements.has(item.id),
            }))}
          />
          <ul className="mt-4 space-y-1 text-sm">
            {overview.achievements.length === 0 ? <li className="text-slate-500">No unlocks yet.</li> : null}
            {overview.achievements.slice(0, 8).map((row) => (
              <li key={row.id} className="flex justify-between gap-3">
                <span>{row.id}</span>
                <span className="tabular-nums font-bold">{row.count}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <h2 className="text-lg font-black">Missions</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600 dark:text-slate-300">A disabled template is left out of the next daily or weekly set.</p>
          <CatalogToggle
            kind="mission"
            items={missionTemplateIndex().map((item) => ({
              id: item.id,
              label: item.description,
              enabled: !disabledMissions.has(item.id),
            }))}
          />
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <h2 className="text-lg font-black">Suspicious XP in the last 24 hours</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Accounts with 12 or more awards, or 400 or more XP, in that window.</p>
        <ul className="mt-3 space-y-1 text-sm">
          {overview.suspicious.length === 0 ? <li className="text-slate-500">Nothing stands out.</li> : null}
          {overview.suspicious.map((row) => (
            <li key={row.username}>@{row.username} · {row.awards} awards · {row.xp} XP</li>
          ))}
        </ul>
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <h2 className="text-lg font-black">Library text to review</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          These public fields mention a hidden answer or a confirmatory result. The library card uses the opening complaint instead. The case text itself is unchanged.
        </p>
        <ul className="mt-3 space-y-1 text-sm">
          {overview.reviews.length === 0 ? <li className="text-slate-500">No public fields matched.</li> : null}
          {overview.reviews.map((row) => (
            <li key={`${row.scenarioId}-${row.field}-${row.reason}`}>
              {row.scenarioId} · {row.field} · {row.reason === 'diagnosis' ? 'mentions a hidden answer' : 'mentions a confirmatory result'}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <h2 className="text-lg font-black">Audit log</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {overview.audits.length === 0 ? <li className="text-slate-500">No admin actions yet.</li> : null}
          {overview.audits.map((row) => (
            <li key={`${row.at}-${row.action}-${row.reason}`}>
              <span className="font-bold">{row.action}</span> by @{row.admin} · {row.reason}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
