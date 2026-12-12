import { practiceProgress, type PracticeProgress } from '@/lib/xp'

export const PRACTICE_XP_EVENT = 'medcess-practice-xp'

export type PracticeXpUpdate = {
  userId: string
  progress: PracticeProgress
}

export function publishPracticeXp(userId: string, lifetimeXp: number) {
  if (typeof window === 'undefined' || !userId || !Number.isFinite(lifetimeXp)) return
  const detail: PracticeXpUpdate = { userId, progress: practiceProgress(lifetimeXp) }
  window.dispatchEvent(new CustomEvent<PracticeXpUpdate>(PRACTICE_XP_EVENT, { detail }))
}
