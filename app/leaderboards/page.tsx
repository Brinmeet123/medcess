import Link from 'next/link'
import { redirect } from 'next/navigation'
import PlayerMark from '@/components/PlayerMark'
import { auth } from '@/lib/auth'
import { parseBoard, parsePage, parsePeriod } from '@/lib/community'
import { loadLeaderboard } from '@/lib/communityStore'

const BOARDS = [
  { id: 'xp', label: 'XP' },
  { id: 'cases', label: 'Cases' },
  { id: 'daily', label: 'Daily Case' },
] as const

const PERIODS = [
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'all', label: 'All time' },
] as const

type PageProps = {
  searchParams?: { board?: string; period?: string; page?: string } | Promise<{ board?: string; period?: string; page?: string }>
}

function scoreLabel(board: string): string {
  if (board === 'cases') return 'cases'
  if (board === 'daily') return 'solved'
  return 'XP'
}

export default async function LeaderboardsPage({ searchParams }: PageProps) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login?callbackUrl=/leaderboards')
  const params = await Promise.resolve(searchParams ?? {})
  const board = parseBoard(params.board)
  const period = board === 'xp' ? parsePeriod(params.period) : 'all'
  const requested = parsePage(params.page)
  const data = await loadLeaderboard({ board, period, page: requested, viewerId: session.user.id })

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Optional competition</p>
      <h1 className="medcess-display text-3xl text-slate-900 dark:text-white">Leaderboards</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
        Boards use verified XP and completed cases. They do not rank speed. Your account name and email stay off the board. Joining is optional.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {BOARDS.map((item) => (
          <Link
            key={item.id}
            href={`/leaderboards?board=${item.id}${item.id === 'xp' ? `&period=${period}` : ''}`}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${board === item.id ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-medcess-dark-muted dark:text-slate-100'}`}
          >
            {item.label}
          </Link>
        ))}
      </div>
      {board === 'xp' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {PERIODS.map((item) => (
            <Link
              key={item.id}
              href={`/leaderboards?board=xp&period=${item.id}`}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${period === item.id ? 'bg-primary-800 text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
      {data.viewer && (
        <p className="mt-4 rounded-2xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-slate-800 dark:border-primary-400/30 dark:bg-primary-900/40 dark:text-slate-100">
          {data.viewer.optedIn
            ? data.viewer.rank
              ? `${data.viewer.label} is rank ${data.viewer.rank} with ${data.viewer.score.toLocaleString()} ${scoreLabel(board)}.`
              : `${data.viewer.label} has no score on this board yet.`
            : 'You are hidden from public boards. Turn participation on from your profile when you want to appear.'}
        </p>
      )}
      {data.rows.length === 0 ? (
        <p className="mt-6 text-sm text-slate-600 dark:text-slate-300">No one is on this board yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-medcess-dark-border">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-medcess-dark-muted dark:text-slate-300">
              <tr>
                <th className="px-3 py-2 font-bold">Rank</th>
                <th className="px-3 py-2 font-bold">Player</th>
                <th className="px-3 py-2 font-bold">Level</th>
                <th className="px-3 py-2 font-bold">Score</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.username} className={row.you ? 'bg-primary-50 dark:bg-primary-900/40' : 'bg-white dark:bg-medcess-dark-card'}>
                  <td className="px-3 py-3 font-black tabular-nums text-slate-900 dark:text-white">{row.rankPlace}</td>
                  <td className="px-3 py-3">
                    <Link href={`/u/${row.username}`} className="inline-flex items-center gap-2 font-bold text-primary-800 hover:underline dark:text-primary-200">
                      <PlayerMark mark={row.mark} label="" />
                      {row.label}
                    </Link>
                    <p className="text-xs text-slate-500">@{row.username}</p>
                  </td>
                  <td className="px-3 py-3 text-slate-700 dark:text-slate-200">
                    {row.level} · {row.rank}
                  </td>
                  <td className="px-3 py-3 font-bold tabular-nums text-slate-900 dark:text-white">
                    {row.score.toLocaleString()} {scoreLabel(board)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.pages > 1 && (
        <div className="mt-4 flex gap-3 text-sm font-bold">
          {data.page > 1 && (
            <Link href={`/leaderboards?board=${board}&period=${period}&page=${data.page - 1}`} className="text-primary-800 dark:text-primary-200">
              Previous
            </Link>
          )}
          {data.page < data.pages && (
            <Link href={`/leaderboards?board=${board}&period=${period}&page=${data.page + 1}`} className="text-primary-800 dark:text-primary-200">
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
