import type { ScenarioProgressInfo } from '@/components/ScenarioList'

const STORAGE_KEY = 'vd_guest_scenario_progress_v1'

export type GuestProgressRow = {
  status: 'completed' | 'in_progress'
  bestScore: number | null
  lastAttemptScore: number | null
  /** Missing means this browser saved the earlier 100-point score. */
  scale?: 100 | 200
  updatedAt: number
}

export type GuestProgressStore = Record<string, GuestProgressRow>

function safeParse(raw: string | null): GuestProgressStore {
  if (!raw) return {}
  try {
    const v = JSON.parse(raw) as unknown
    if (!v || typeof v !== 'object') return {}
    return v as GuestProgressStore
  } catch {
    return {}
  }
}

export function readGuestScenarioProgress(): GuestProgressStore {
  if (typeof window === 'undefined') return {}
  return safeParse(localStorage.getItem(STORAGE_KEY))
}

function pointsOn200(score: number | null, scale: 100 | 200 | undefined): number | null {
  if (score == null) return null
  if (scale === 200) return score
  return score * 2
}

export function guestProgressToScenarioMap(store: GuestProgressStore): Record<string, ScenarioProgressInfo> {
  const out: Record<string, ScenarioProgressInfo> = {}
  for (const [id, row] of Object.entries(store)) {
    const outOf: 200 = 200
    out[id] = {
      status: row.status === 'completed' ? 'completed' : 'in_progress',
      bestScore: pointsOn200(row.bestScore, row.scale),
      lastAttemptScore: pointsOn200(row.lastAttemptScore, row.scale),
      bestOutOf: outOf,
      lastOutOf: outOf,
    }
  }
  return out
}

export function recordGuestScenarioCompletion(scenarioId: string, score: number, scale: 200 = 200): void {
  if (typeof window === 'undefined') return
  const prev = readGuestScenarioProgress()
  const prior = prev[scenarioId]
  const priorBest = pointsOn200(prior?.bestScore ?? null, prior?.scale) ?? score
  const bestScore = Math.max(priorBest, score)
  const next: GuestProgressStore = {
    ...prev,
    [scenarioId]: {
      status: 'completed',
      bestScore,
      lastAttemptScore: score,
      scale,
      updatedAt: Date.now(),
    },
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event('guest-scenario-progress'))
}
