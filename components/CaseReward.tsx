'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Star } from 'lucide-react'
import type { CaseRewardView } from '@/lib/caseReward'
import PracticeXpProgress from '@/components/PracticeXpProgress'
import RankIcon from '@/components/RankIcon'

type Props = {
  reward: CaseRewardView & { saveHref?: string }
  scenarioId: string
}

function useCountUp(amount: number): number {
  const [value, setValue] = useState(0)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || amount <= 0) {
      setValue(amount)
      return
    }
    let frame = 0
    const start = performance.now()
    const duration = 700
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      setValue(Math.round(amount * progress))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [amount])

  return value
}

export default function CaseReward({ reward, scenarioId }: Props) {
  const counted = useCountUp(reward.confirmed ? reward.awardedNow : reward.potential)
  const starLabel =
    reward.stars == null
      ? null
      : reward.stars === 0
        ? 'No stars. Scores of 60% and above earn stars.'
        : `${reward.stars} of 3 stars`

  return (
    <section aria-label="Case rewards" className="relative mb-6 space-y-4">
      {reward.leveledUp && reward.level != null && (
        <div className="relative overflow-hidden rounded-2xl border border-primary-300 bg-primary-800 px-4 py-4 text-white motion-safe:animate-fade-in dark:border-primary-400/40">
          <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center gap-3 motion-safe:opacity-100 motion-reduce:hidden" aria-hidden="true">
            {Array.from({ length: 7 }, (_, index) => (
              <span
                key={index}
                className="mt-1 h-2 w-2 rounded-sm bg-primary-200 motion-safe:animate-confetti-fall"
                style={{ animationDelay: `${index * 70}ms` }}
              />
            ))}
          </div>
          <p className="medcess-display flex items-center gap-2 text-lg" role="status">
            <RankIcon level={reward.level} className="h-5 w-5" />
            Level {reward.level} · {reward.rank}
          </p>
          <p className="mt-1 text-sm text-primary-100">
            You moved up from {reward.previousRank}. This rank is a practice title, not a medical credential.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="medcess-display text-2xl text-slate-900 dark:text-[#F8FAFC]">Case completed</h2>
          <p className={`mt-1 text-sm font-bold ${reward.diagnosisCorrect ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200'}`}>
            {reward.diagnosisCorrect ? 'Correct diagnosis' : 'Not the correct diagnosis'}
          </p>
        </div>
        {reward.scorePercent != null && (
          <p className="text-sm font-semibold tabular-nums text-slate-600 dark:text-slate-300">
            {Math.round(reward.scorePercent)}%
          </p>
        )}
      </div>

      {starLabel && (
        <div className="flex items-center gap-1" aria-label={starLabel}>
          {[1, 2, 3].map((star) => {
            const filled = reward.stars != null && star <= reward.stars
            return (
              <Star
                key={star}
                className={`h-6 w-6 motion-safe:animate-star-in ${filled ? 'fill-primary-500 text-primary-600' : 'text-slate-300 dark:text-slate-600'}`}
                style={{ animationDelay: `${(star - 1) * 120}ms` }}
                aria-hidden="true"
              />
            )
          })}
          <span className="sr-only">{starLabel}</span>
        </div>
      )}

      {reward.personalBest && (
        <p className="rounded-xl bg-primary-50 px-3 py-2 text-sm font-bold text-primary-900 motion-safe:animate-fade-in dark:bg-primary-900/40 dark:text-primary-100" role="status">
          New personal best
          {reward.previousBest != null ? ` · previous best ${reward.previousBest}/200` : ''}
        </p>
      )}
      {!reward.personalBest && reward.previousBest != null && (
        <p className="text-sm text-slate-600 dark:text-slate-300">Previous best {reward.previousBest}/200</p>
      )}

      <div className="rounded-2xl border border-primary-200 bg-white p-4 dark:border-primary-400/30 dark:bg-medcess-dark-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="medcess-display text-lg text-slate-900 dark:text-[#F8FAFC]">
            {reward.confirmed ? 'XP earned' : 'XP ready to save'}
          </h3>
          <p className="text-2xl font-black tabular-nums text-primary-800 dark:text-primary-100" aria-live="polite">
            +{counted}
          </p>
        </div>
        {reward.lines.length > 0 ? (
          <ul className="mt-3 space-y-1.5 text-sm">
            {reward.lines.map((line) => (
              <li key={line.key} className="flex items-center justify-between gap-3 text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4 text-primary-700 dark:text-primary-300" aria-hidden="true" />
                  {line.label}
                </span>
                <span className="font-bold tabular-nums">+{line.amount}</span>
              </li>
            ))}
          </ul>
        ) : reward.confirmed ? (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            No new XP for this replay. First-time rewards for this case are already saved.
          </p>
        ) : null}
        <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{reward.reasoningNote}</p>
        {!reward.confirmed && reward.saveHref && (
          <div className="mt-4 space-y-2">
            <p className="text-sm text-primary-900 dark:text-primary-100">
              {reward.alreadyStored
                ? 'This result is saved on this device. Create a free account to keep the XP, your streak, and your case history.'
                : 'Create a free account to save this result, keep the XP, and build a streak.'}
            </p>
            <Link href={reward.saveHref} className="medcess-btn-primary inline-flex min-h-11 text-sm">
              Save my progress
            </Link>
          </div>
        )}
      </div>

      {reward.confirmed && reward.lifetimeXp != null && <PracticeXpProgress lifetimeXp={reward.lifetimeXp} />}

      <div className="grid gap-3 sm:grid-cols-2">
        {reward.streak && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Streak</p>
            <p className="mt-1 text-lg font-black tabular-nums text-slate-900 dark:text-white">
              {reward.streak.current} day{reward.streak.current === 1 ? '' : 's'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Longest {reward.streak.longest}. {reward.streak.increased ? 'Today counted.' : 'One practice day counts once.'}
            </p>
          </div>
        )}
        {reward.specialty && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{reward.specialty.name}</p>
            <p className="mt-1 text-lg font-black tabular-nums text-slate-900 dark:text-white">
              {reward.specialty.completed}/{reward.specialty.total}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">Unique cases completed in this specialty.</p>
          </div>
        )}
        {reward.weekly && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card sm:col-span-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">This week</p>
            <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
              {Math.min(reward.weekly.count, reward.weekly.goal)}/{reward.weekly.goal} activities
              {reward.weekly.justCompleted ? ' · weekly goal complete' : ''}
            </p>
          </div>
        )}
        {reward.specialty?.stars != null && reward.specialty.stars > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Specialty mastery</p>
            <p className="mt-1 text-lg font-black text-slate-900 dark:text-white">{reward.specialty.stars} of 5 stars</p>
          </div>
        )}
      </div>

      {reward.unlockedAchievements && reward.unlockedAchievements.length > 0 && (
        <div className="rounded-2xl border border-primary-200 bg-primary-50 p-4 motion-safe:animate-fade-in dark:border-primary-400/30 dark:bg-primary-900/30" role="status">
          <p className="text-xs font-bold uppercase tracking-wide text-primary-800 dark:text-primary-200">Achievement unlocked</p>
          <ul className="mt-2 space-y-1">
            {reward.unlockedAchievements.map((item) => (
              <li key={item.id} className="text-sm font-bold text-slate-900 dark:text-white">
                {item.title}
                <span className="ml-2 text-xs font-semibold uppercase text-slate-500">{item.rarity}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {reward.missions && reward.missions.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-medcess-dark-border dark:bg-medcess-dark-card">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Missions</p>
          <ul className="mt-2 space-y-2">
            {reward.missions.map((mission) => (
              <li key={mission.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-slate-800 dark:text-slate-100">
                  {mission.complete ? <Check className="mr-1 inline h-4 w-4 text-emerald-600" aria-hidden="true" /> : null}
                  {mission.description}
                </span>
                <span className="shrink-0 font-bold tabular-nums text-slate-600 dark:text-slate-300">
                  {mission.progress}/{mission.target}
                  {mission.justAwarded ? ` · +${mission.xp}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <a href="#case-review" className="medcess-btn-secondary min-h-11 text-center text-sm">
          Review case
        </a>
        <button
          type="button"
          onClick={() => {
            window.location.href = `/scenarios/${scenarioId}`
          }}
          className="medcess-btn-secondary min-h-11 text-center text-sm"
        >
          Retry case
        </button>
        {reward.nextCase ? (
          <Link href={`/scenarios/${reward.nextCase.id}`} className="medcess-btn-primary min-h-11 text-center text-sm">
            Next patient
          </Link>
        ) : (
          <Link href="/scenarios" className="medcess-btn-primary min-h-11 text-center text-sm">
            Case library
          </Link>
        )}
        <Link href="/dashboard" className="medcess-btn-secondary min-h-11 text-center text-sm">
          Return to dashboard
        </Link>
      </div>
    </section>
  )
}
