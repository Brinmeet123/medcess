import { Zap } from 'lucide-react'
import { levelMeter } from '@/lib/xp'

type Props = {
  lifetimeXp: number
}

export default function PracticeXpProgress({ lifetimeXp }: Props) {
  const meter = levelMeter(lifetimeXp)

  return (
    <div className="rounded-2xl bg-primary-50 p-4 ring-1 ring-inset ring-primary-200 dark:bg-primary-900/40 dark:ring-primary-800/60 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800 dark:bg-primary-800 dark:text-primary-100">
            <Zap aria-hidden="true" className="h-5 w-5 fill-current" />
          </span>
          <p className="medcess-display text-xl text-primary-900 dark:text-primary-50">
            {meter.maxLevel ? 'Max level' : `Level ${meter.level}`}
          </p>
        </div>
        <p className="rounded-full bg-white px-3 py-1 text-xs font-bold tabular-nums text-primary-900 ring-1 ring-primary-200 dark:bg-primary-900 dark:text-primary-100 dark:ring-primary-800">
          {meter.lifetimeXp} total XP
        </p>
      </div>

      <div
        role="progressbar"
        aria-label={meter.maxLevel ? 'Max level' : `Progress to level ${meter.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={meter.levelSpan ?? 1}
        aria-valuenow={meter.maxLevel ? 1 : meter.earnedInLevel}
        aria-valuetext={meter.maxLevel ? 'Max level' : `${meter.earnedInLevel} of ${meter.levelSpan} XP`}
        className="mt-4 h-3 overflow-hidden rounded-full bg-primary-200 dark:bg-primary-900"
      >
        <div
          className="h-full rounded-full bg-primary-600 dark:bg-primary-400"
          style={{ width: `${meter.percent}%` }}
        />
      </div>

      {meter.maxLevel ? (
        <p className="mt-2 text-sm font-semibold text-primary-900 dark:text-primary-100">Max level</p>
      ) : (
        <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs font-semibold tabular-nums text-primary-900 dark:text-primary-100">
          <p>{meter.earnedInLevel}/{meter.levelSpan} XP</p>
          <p>{meter.xpToNext} XP to level {meter.level + 1}</p>
        </div>
      )}
    </div>
  )
}
