import Link from 'next/link'
import { notFound } from 'next/navigation'
import { scenarios } from '@/data/scenarios'
import { auth } from '@/lib/auth'
import { evaluateAchievements } from '@/lib/achievements'
import { profileForViewer } from '@/lib/communityStore'
import PlayerMark from '@/components/PlayerMark'
import { RANK_DISCLAIMER } from '@/lib/xp'

function achievementTitles(): Map<string, string> {
  const totals = new Map<string, number>()
  for (const scenario of scenarios) totals.set(scenario.specialty, (totals.get(scenario.specialty) ?? 0) + 1)
  return new Map(
    evaluateAchievements({
      attempts: [],
      dailies: [],
      xp: [],
      specialties: [...totals.entries()].map(([name, total]) => ({ name, total })),
    }).map((item) => [item.id, item.title])
  )
}

type PageProps = { params: { username: string } | Promise<{ username: string }> }

export default async function PublicProfilePage({ params }: PageProps) {
  const { username } = await Promise.resolve(params)
  const session = await auth()
  const profile = await profileForViewer(username, session?.user?.id ?? null)
  if (profile.missing) notFound()
  if (!profile.allowed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <h1 className="medcess-display text-2xl text-slate-900 dark:text-white">Private profile</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">@{profile.username} has not shared this profile.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Player</p>
      <div className="mt-2 flex items-center gap-3">
        <PlayerMark mark={profile.mark} size="md" label={`${profile.label} avatar`} />
        <h1 className="medcess-display text-3xl text-slate-900 dark:text-white">{profile.label}</h1>
      </div>
      <p className="text-sm text-slate-500">@{profile.username}</p>
      <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
        Level {profile.level} · {profile.rank}
      </p>
      <p className="text-xs text-slate-500">{RANK_DISCLAIMER}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-2xl border border-slate-200 p-3 dark:border-medcess-dark-border">
          <dt className="text-xs font-bold uppercase text-slate-500">XP</dt>
          <dd className="text-xl font-black text-slate-900 dark:text-white">{profile.lifetimeXp.toLocaleString()}</dd>
        </div>
        <div className="rounded-2xl border border-slate-200 p-3 dark:border-medcess-dark-border">
          <dt className="text-xs font-bold uppercase text-slate-500">Cases</dt>
          <dd className="text-xl font-black text-slate-900 dark:text-white">{profile.completed}</dd>
        </div>
        <div className="rounded-2xl border border-slate-200 p-3 dark:border-medcess-dark-border">
          <dt className="text-xs font-bold uppercase text-slate-500">Accuracy</dt>
          <dd className="text-xl font-black text-slate-900 dark:text-white">{profile.accuracy == null ? '—' : `${profile.accuracy}%`}</dd>
        </div>
        <div className="rounded-2xl border border-slate-200 p-3 dark:border-medcess-dark-border">
          <dt className="text-xs font-bold uppercase text-slate-500">Average</dt>
          <dd className="text-xl font-black text-slate-900 dark:text-white">{profile.average == null ? '—' : `${profile.average}/200`}</dd>
        </div>
      </dl>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Daily Cases solved: {profile.dailySolved}</p>
      {profile.joinedAt && (
        <p className="mt-1 text-sm text-slate-500">
          Joined {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(profile.joinedAt)}
        </p>
      )}
      {profile.featured.length > 0 && (
        <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">
          Featured: {profile.featured.map((id) => achievementTitles().get(id) ?? 'Achievement').join(', ')}
        </p>
      )}
      {profile.self && (
        <Link href="/profile" className="mt-4 inline-block text-sm font-bold text-primary-800 dark:text-primary-200">
          Edit profile
        </Link>
      )}
    </div>
  )
}
