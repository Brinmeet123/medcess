'use client'

import { useEffect, useState } from 'react'
import { levelMeter, RANK_DISCLAIMER } from '@/lib/xp'
import RankIcon from '@/components/RankIcon'

type Props = {
  lifetimeXp: number
}

export default function PracticeXpProgress({ lifetimeXp }: Props) {
  const meter = levelMeter(lifetimeXp)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setWidth(meter.percent)
      return
    }
    const frame = requestAnimationFrame(() => setWidth(meter.percent))
    return () => cancelAnimationFrame(frame)
  }, [meter.percent])

  return (
    <div className="rounded-2xl bg-primary-50 p-4 ring-1 ring-inset ring-primary-200 dark:bg-primary-900/40 dark:ring-primary-800/60 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800 dark:bg-primary-800 dark:text-primary-100">
            <RankIcon level={meter.level} className="h-5 w-5" />
          </span>
          <div>
            <p className="medcess-display text-xl text-primary-900 dark:text-primary-50">
              Level {meter.level}
            </p>
            <p className="text-sm font-semibold text-primary-800 dark:text-primary-100">{meter.rank}</p>
          </div>
        </div>
        <p className="rounded-full bg-white px-3 py-1 text-xs font-bold tabular-nums text-primary-900 ring-1 ring-primary-200 dark:bg-primary-900 dark:text-primary-100 dark:ring-primary-800">
          {meter.lifetimeXp.toLocaleString()} XP
        </p>
      </div>

      <div
        role="progressbar"
        aria-label={meter.maxed ? 'Highest rank' : `Progress to level ${meter.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={meter.maxed ? 100 : meter.levelSpan}
        aria-valuenow={meter.maxed ? 100 : meter.earnedInLevel}
        aria-valuetext={
          meter.maxed
            ? `${meter.rank}, highest rank`
            : `${meter.earnedInLevel} of ${meter.levelSpan} XP`
        }
        className="mt-4 h-3 overflow-hidden rounded-full bg-primary-200 dark:bg-primary-900"
      >
        <div
          className="h-full rounded-full bg-primary-600 motion-safe:transition-[width] motion-safe:duration-700 dark:bg-primary-400"
          style={{ width: `${width}%` }}
        />
      </div>

      <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs font-semibold tabular-nums text-primary-900 dark:text-primary-100">
        {meter.maxed ? (
          <p>Highest rank</p>
        ) : (
          <>
            <p>
              {meter.earnedInLevel.toLocaleString()}/{meter.levelSpan.toLocaleString()} XP
            </p>
            <p>
              {meter.xpToNext.toLocaleString()} XP to level {meter.level + 1}
            </p>
          </>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{RANK_DISCLAIMER}</p>
    </div>
  )
}
