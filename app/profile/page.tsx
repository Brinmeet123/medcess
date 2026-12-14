import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AVATAR_CHOICES } from '@/lib/avatars'
import CommunityNotice from '@/components/CommunityNotice'
import PlayerMark from '@/components/PlayerMark'
import { auth } from '@/lib/auth'
import { saveProfile } from '@/lib/communityActions'
import { profileForViewer } from '@/lib/communityStore'
import { loadEngagement } from '@/lib/engagement'
import { prisma } from '@/lib/prisma'
import { RANK_DISCLAIMER } from '@/lib/xp'

type PageProps = { searchParams?: { saved?: string; error?: string } | Promise<{ saved?: string; error?: string }> }

const field =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-medcess-dark-border dark:bg-medcess-dark-muted dark:text-white'

export default async function ProfilePage({ searchParams }: PageProps) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login?callbackUrl=/profile')
  const params = await Promise.resolve(searchParams ?? {})
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      username: true,
      publicName: true,
      profileVisibility: true,
      leaderboardOptIn: true,
      showJoinedAt: true,
      showAvatar: true,
      avatarId: true,
      featuredAchievementIds: true,
    },
  })
  if (!user) redirect('/login')
  const [preview, engagement] = await Promise.all([
    profileForViewer(user.username, session.user.id),
    loadEngagement(session.user.id),
  ])
  const unlocked = engagement.achievements.filter((item) => item.unlockedAt)

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Your account</p>
      <h1 className="medcess-display text-3xl text-slate-900 dark:text-white">Profile</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        Other people see @{user.username}
        {user.publicName ? ` as ${user.publicName}` : ''}. Your account name and email stay private.
      </p>
      <CommunityNotice error={params.error} saved={params.saved ? 'Profile saved.' : undefined} />
      <div className="mt-4 flex flex-wrap gap-3 text-sm font-bold">
        <Link href={`/u/${user.username}`} className="text-primary-800 hover:underline dark:text-primary-200">Open public page</Link>
      </div>

      {preview.allowed && (
        <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Preview</p>
          <div className="mt-2 flex items-center gap-3">
            <PlayerMark mark={preview.mark} size="md" label={`${preview.label} avatar`} />
            <h2 className="text-xl font-black text-slate-900 dark:text-white">{preview.label}</h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Level {preview.level} · {preview.rank} · {preview.lifetimeXp.toLocaleString()} XP
          </p>
          <p className="mt-1 text-xs text-slate-500">{RANK_DISCLAIMER}</p>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
            {preview.completed} cases · {preview.accuracy == null ? 'No accuracy yet' : `${preview.accuracy}% exact diagnoses`} ·{' '}
            {preview.average == null ? 'No average yet' : `${preview.average}/200 average`}
          </p>
        </section>
      )}

      <form action={saveProfile} className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
        <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
          Public name
          <input name="publicName" defaultValue={user.publicName ?? ''} maxLength={32} className={field} placeholder="Optional name other people see" />
        </label>
        <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
          Who can open your profile
          <select name="visibility" defaultValue={user.profileVisibility === 'public' ? 'public' : 'private'} className={field}>
            <option value="private">Only you</option>
            <option value="public">Anyone with your username</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <input type="checkbox" name="leaderboard" defaultChecked={user.leaderboardOptIn} />
          Show me on public leaderboards
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <input type="checkbox" name="showJoined" defaultChecked={user.showJoinedAt} />
          Show the date I joined
        </label>
        <fieldset>
          <legend className="text-sm font-bold text-slate-800 dark:text-slate-100">Avatar</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AVATAR_CHOICES.map((choice) => {
              const mark =
                choice.id === 'initials'
                  ? { kind: 'initials' as const, text: user.username.slice(0, 2).toUpperCase() }
                  : { kind: 'icon' as const, id: choice.id }
              return (
                <label key={choice.id} className="flex items-center gap-2 rounded-xl border border-slate-200 px-2 py-2 text-sm text-slate-700 dark:border-medcess-dark-border dark:text-slate-200">
                  <input type="radio" name="avatar" value={choice.id} defaultChecked={user.avatarId === choice.id} />
                  <PlayerMark mark={mark} label={choice.label} />
                  {choice.label}
                </label>
              )
            })}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <input type="checkbox" name="showAvatar" defaultChecked={user.showAvatar} />
          Show my avatar to other people
        </label>
        {unlocked.length > 0 && (
          <fieldset>
            <legend className="text-sm font-bold text-slate-800 dark:text-slate-100">Featured achievements (up to 3)</legend>
            <div className="mt-2 space-y-1">
              {unlocked.map((item) => (
                <label key={item.id} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input type="checkbox" name="featured" value={item.id} defaultChecked={user.featuredAchievementIds.includes(item.id)} />
                  {item.title}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button type="submit" className="medcess-btn-primary min-h-11 text-sm">Save profile</button>
      </form>
    </div>
  )
}
