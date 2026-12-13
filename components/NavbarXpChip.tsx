'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PRACTICE_XP_EVENT, type PracticeXpUpdate } from '@/lib/practiceXpEvents'
import { levelMeter, type PracticeProgress } from '@/lib/xp'

type ChipState =
  | { phase: 'signed-out' }
  | { phase: 'loading'; userId: string }
  | { phase: 'ready'; userId: string; progress: PracticeProgress }

function isProgress(value: unknown): value is PracticeProgress {
  if (!value || typeof value !== 'object') return false
  const row = value as PracticeProgress
  return typeof row.level === 'number' && typeof row.lifetimeXp === 'number'
}

export default function NavbarXpChip() {
  const pathname = usePathname()
  const { data: session, status } = useSession()
  const userId = session?.user?.id ?? null
  const [chip, setChip] = useState<ChipState>({ phase: 'signed-out' })

  useEffect(() => {
    if (status === 'loading') return
    if (!userId) {
      setChip({ phase: 'signed-out' })
      return
    }

    const requestUser = userId
    const controller = new AbortController()
    setChip((current) =>
      current.phase === 'ready' && current.userId === requestUser
        ? current
        : { phase: 'loading', userId: requestUser }
    )

    fetch('/api/progress/snapshot', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null
        return (await response.json()) as PracticeProgress & { userId?: string }
      })
      .then((data) => {
        if (controller.signal.aborted || !data || data.userId !== requestUser || !isProgress(data)) return
        setChip({
          phase: 'ready',
          userId: requestUser,
          progress: {
            level: data.level,
            rank: data.rank ?? '',
            lifetimeXp: data.lifetimeXp,
            nextLevelAt: data.nextLevelAt,
            xpToNext: data.xpToNext,
            maxed: data.maxed ?? false,
          },
        })
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        if (controller.signal.aborted) return
        setChip((current) =>
          current.phase === 'ready' && current.userId === requestUser
            ? current
            : { phase: 'loading', userId: requestUser }
        )
      })

    return () => controller.abort()
  }, [userId, status, pathname])

  useEffect(() => {
    function onUpdate(event: Event) {
      const detail = (event as CustomEvent<PracticeXpUpdate>).detail
      if (!detail?.userId || !isProgress(detail.progress)) return
      setChip((current) => {
        if (!userId || detail.userId !== userId) return current
        if (current.phase === 'signed-out' || current.userId !== userId) return current
        return { phase: 'ready', userId, progress: detail.progress }
      })
    }

    window.addEventListener(PRACTICE_XP_EVENT, onUpdate)
    return () => window.removeEventListener(PRACTICE_XP_EVENT, onUpdate)
  }, [userId])

  const display: ChipState | null = !userId
    ? null
    : chip.phase !== 'signed-out' && chip.userId === userId
      ? chip
      : { phase: 'loading', userId }

  if (!display) return null

  if (display.phase === 'loading') {
    return (
      <span
        className="inline-flex h-9 min-w-[4.5rem] items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-2 dark:border-primary-400/30 dark:bg-primary-900/60"
        aria-busy="true"
        aria-live="polite"
        aria-label="Loading practice level"
      >
        <span className="size-3.5 animate-pulse rounded-full bg-primary-200 dark:bg-primary-700" />
        <span className="h-1.5 w-8 animate-pulse rounded-full bg-primary-200 dark:bg-primary-800" />
      </span>
    )
  }

  const meter = levelMeter(display.progress.lifetimeXp)
  const label = meter.maxed
    ? `${meter.rank}, highest rank, ${meter.lifetimeXp} total XP`
    : `Level ${meter.level}, ${meter.rank}, ${meter.earnedInLevel} of ${meter.levelSpan} XP toward level ${meter.level + 1}, ${meter.lifetimeXp} total XP`

  return (
    <Link
      href="/dashboard#practice-progress"
      title={label}
      className="inline-flex h-9 max-w-[9.5rem] items-center gap-1.5 rounded-full border border-primary-200 bg-white px-1.5 text-primary-900 shadow-sm hover:bg-primary-50 sm:max-w-none sm:gap-2 sm:px-2 dark:border-primary-400/40 dark:bg-medcess-dark-card dark:text-primary-50 dark:hover:bg-medcess-dark-muted"
    >
      <Zap className="size-3.5 shrink-0 fill-current text-primary-700 dark:text-primary-300" aria-hidden="true" />
      <span className="text-xs font-black leading-none sm:hidden">Lv {meter.level}</span>
      <span className="hidden text-xs font-black leading-none sm:inline">
        Level {meter.level}
      </span>
      <span className="hidden max-w-[8.5rem] truncate text-[11px] font-semibold leading-none xl:inline">
        {meter.rank}
      </span>
      <span
        className="h-1.5 w-8 overflow-hidden rounded-full bg-primary-200 sm:w-14 dark:bg-primary-900"
        role="progressbar"
        aria-label={meter.maxed ? 'Highest rank' : `Progress to level ${meter.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={meter.maxed ? 100 : meter.levelSpan}
        aria-valuenow={meter.maxed ? 100 : meter.earnedInLevel}
        aria-valuetext={meter.maxed ? meter.rank : `${meter.earnedInLevel} of ${meter.levelSpan} XP`}
      >
        <span className="block h-full rounded-full bg-primary-600 dark:bg-primary-400" style={{ width: `${meter.percent}%` }} />
      </span>
      <span className="hidden text-[11px] font-bold tabular-nums text-primary-800 md:inline dark:text-primary-200">
        {meter.lifetimeXp} XP
      </span>
    </Link>
  )
}
