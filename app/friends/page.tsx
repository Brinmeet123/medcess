import Link from 'next/link'
import { redirect } from 'next/navigation'
import CommunityNotice from '@/components/CommunityNotice'
import { scenarios } from '@/data/scenarios'
import { auth } from '@/lib/auth'
import { requestFriend, startChallenge, updateFriend } from '@/lib/communityActions'
import { challengeHistory, friendLists } from '@/lib/communityStore'

type PageProps = { searchParams?: { error?: string; sent?: string; updated?: string } | Promise<{ error?: string; sent?: string; updated?: string }> }

const field =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-medcess-dark-border dark:bg-medcess-dark-muted dark:text-white'

export default async function FriendsPage({ searchParams }: PageProps) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login?callbackUrl=/friends')
  const params = await Promise.resolve(searchParams ?? {})
  const [lists, history] = await Promise.all([friendLists(session.user.id), challengeHistory(session.user.id)])
  const cases = scenarios.map((scenario) => ({
    id: scenario.id,
    label: `${scenario.title} · ${scenario.specialty} · ${scenario.difficulty}`,
  }))

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Community</p>
      <h1 className="medcess-display text-3xl text-slate-900 dark:text-white">Friends</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        Find someone by username. Challenges compare scores after both of you finish and do not add extra XP.
      </p>
      <CommunityNotice
        error={params.error}
        saved={params.sent ? 'Friend request sent.' : params.updated ? 'Updated.' : undefined}
      />

      <form action={requestFriend} className="mt-4 flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card sm:flex-row sm:items-end">
        <label className="block flex-1 text-sm font-bold text-slate-800 dark:text-slate-100">
          Username
          <input name="username" className={field} placeholder="their-username" autoComplete="off" />
        </label>
        <button type="submit" className="medcess-btn-primary min-h-11 text-sm">Send request</button>
      </form>

      <FriendSection title="Requests for you" rows={lists.incoming} actions={['accept', 'decline', 'block']} />
      <FriendSection title="Waiting" rows={lists.outgoing} actions={[]} />
      <FriendSection title="Friends" rows={lists.friends} actions={['remove', 'block']} />

      {lists.friends.length > 0 && (
        <form action={startChallenge} className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <h2 className="text-lg font-black text-slate-900 dark:text-white">Challenge a friend</h2>
          <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
            Friend
            <select name="friend" className={field}>
              {lists.friends.map((friend) => (
                <option key={friend.username} value={friend.username}>{friend.label}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
            Case
            <select name="scenarioId" className={field}>
              {cases.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="medcess-btn-primary min-h-11 text-sm">Create challenge</button>
        </form>
      )}

      <section className="mt-4">
        <h2 className="text-lg font-black text-slate-900 dark:text-white">Challenge history</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">No challenges yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {history.map((item) => (
              <li key={item.code} className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-medcess-dark-border">
                <Link href={`/challenges/${item.code}`} className="font-bold text-primary-800 hover:underline dark:text-primary-200">
                  {item.title}
                </Link>
                <p className="text-slate-600 dark:text-slate-300">
                  {item.withLabel} · {item.status}
                  {item.revealed && item.yourPoints != null && item.theirPoints != null
                    ? ` · You ${item.yourPoints}/200 · They ${item.theirPoints}/200`
                    : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function FriendSection({
  title,
  rows,
  actions,
}: {
  title: string
  rows: { username: string; label: string }[]
  actions: Array<'accept' | 'decline' | 'remove' | 'block'>
}) {
  if (rows.length === 0) return null
  return (
    <section className="mt-4">
      <h2 className="text-lg font-black text-slate-900 dark:text-white">{title}</h2>
      <ul className="mt-2 space-y-2">
        {rows.map((row) => (
          <li key={`${title}-${row.username}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-medcess-dark-border">
            <p className="text-sm font-bold text-slate-900 dark:text-white">{row.label} <span className="font-medium text-slate-500">@{row.username}</span></p>
            <div className="flex gap-2">
              {actions.map((action) => (
                <form key={action} action={updateFriend}>
                  <input type="hidden" name="username" value={row.username} />
                  <input type="hidden" name="action" value={action} />
                  <button type="submit" className="text-sm font-bold text-primary-800 dark:text-primary-200">
                    {action === 'accept' ? 'Accept' : action === 'decline' ? 'Decline' : action === 'remove' ? 'Remove' : 'Block'}
                  </button>
                </form>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
