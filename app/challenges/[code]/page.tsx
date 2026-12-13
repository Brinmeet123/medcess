import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import CommunityNotice from '@/components/CommunityNotice'
import CopyTextButton from '@/components/CopyTextButton'
import { auth } from '@/lib/auth'
import { acceptChallengeAction, declineChallengeAction } from '@/lib/communityActions'
import { challengeView } from '@/lib/communityStore'

type PageProps = {
  params: { code: string } | Promise<{ code: string }>
  searchParams?: { error?: string } | Promise<{ error?: string }>
}

export default async function ChallengePage({ params, searchParams }: PageProps) {
  const { code } = await Promise.resolve(params)
  const query = await Promise.resolve(searchParams ?? {})
  const session = await auth()
  if (!session?.user?.id) redirect(`/login?callbackUrl=/challenges/${code}`)
  const challenge = await challengeView(code, session.user.id)
  if (!challenge) notFound()
  const headerList = headers()
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host') ?? 'medcess.org'
  const proto = headerList.get('x-forwarded-proto') ?? 'https'
  const link = `${proto}://${host}/challenges/${challenge.code}`

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Friend challenge</p>
      <h1 className="medcess-display text-3xl text-slate-900 dark:text-white">{challenge.title}</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        {challenge.chiefComplaint} · {challenge.specialty} · {challenge.difficulty}
      </p>
      <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
        {challenge.challenger} challenged {challenge.opponent ?? 'a friend'} · {challenge.status}
      </p>
      <CommunityNotice error={query.error} />
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
        Scores appear after both players finish. This challenge does not award extra XP.
      </p>
      {challenge.youFinished && !challenge.scores && (
        <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Your result is saved. Waiting for the other player.</p>
      )}
      {challenge.scores && (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl border border-slate-200 p-3 dark:border-medcess-dark-border">
            <dt className="text-xs font-bold uppercase text-slate-500">{challenge.challenger}</dt>
            <dd className="text-xl font-black text-slate-900 dark:text-white">{challenge.scores.challengerPoints ?? '—'}/200</dd>
            <dd className="text-xs text-slate-500">{challenge.scores.challengerCorrect ? 'Exact diagnosis' : 'Not exact'}</dd>
          </div>
          <div className="rounded-2xl border border-slate-200 p-3 dark:border-medcess-dark-border">
            <dt className="text-xs font-bold uppercase text-slate-500">{challenge.opponent}</dt>
            <dd className="text-xl font-black text-slate-900 dark:text-white">{challenge.scores.opponentPoints ?? '—'}/200</dd>
            <dd className="text-xs text-slate-500">{challenge.scores.opponentCorrect ? 'Exact diagnosis' : 'Not exact'}</dd>
          </div>
        </dl>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/scenarios/${challenge.scenarioId}`} className="medcess-btn-primary min-h-11 text-sm">Open case</Link>
        <CopyTextButton value={link} label="Copy invite link" />
        {challenge.canAccept && challenge.status === 'pending' && (
          <form action={acceptChallengeAction}>
            <input type="hidden" name="code" value={challenge.code} />
            <button type="submit" className="medcess-btn-secondary min-h-11 text-sm">Accept</button>
          </form>
        )}
        {challenge.canDecline && (
          <form action={declineChallengeAction}>
            <input type="hidden" name="code" value={challenge.code} />
            <button type="submit" className="text-sm font-bold text-slate-600 dark:text-slate-300">Decline</button>
          </form>
        )}
      </div>
    </div>
  )
}
