'use client'

import { useState, useMemo, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import type { ScenarioDifficulty } from '@/data/scenarios'
import { SPECIALTY_FILTER_ALL, type SpecialtyFilterValue } from '@/data/specialties'
import { sortLibraryCards, type LibrarySort, type PublicCaseCard } from '@/lib/caseCatalog'
import { orderWithFreeCasesFirst } from '@/lib/caseAccess'
import {
  readGuestScenarioProgress,
  guestProgressToScenarioMap,
} from '@/lib/guestScenarioProgress'
import ScenarioCard from './ScenarioCard'
import SpecialtyFilter from './SpecialtyFilter'
import SimulatorHelpButton from './simulator/SimulatorHelpButton'
import { APP_NAME } from '@/lib/branding'

export type ScenarioProgressInfo = {
  status: string
  bestScore: number | null
  lastAttemptScore: number | null
  bestOutOf?: 200 | null
  lastOutOf?: 200 | null
}

type StatusFilter = 'all' | 'not_started' | 'in_progress' | 'completed' | 'recommended'

type Props = {
  scenarios: PublicCaseCard[]
  progressByScenario?: Record<string, ScenarioProgressInfo>
  recommendedId?: string | null
}

function matchesSearch(card: PublicCaseCard, q: string): boolean {
  if (!q.trim()) return true
  const n = q.trim().toLowerCase()
  return (
    card.title.toLowerCase().includes(n) ||
    card.presentation.toLowerCase().includes(n) ||
    card.chiefComplaint.toLowerCase().includes(n) ||
    card.specialty.toLowerCase().includes(n)
  )
}

export default function ScenarioList({ scenarios, progressByScenario = {}, recommendedId = null }: Props) {
  const { status } = useSession()
  const isAuthenticated = status === 'authenticated'
  const sessionReady = status !== 'loading'

  const [selectedSpecialty, setSelectedSpecialty] = useState<SpecialtyFilterValue>(SPECIALTY_FILTER_ALL)
  const [selectedDifficulty, setSelectedDifficulty] = useState<ScenarioDifficulty | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortBy, setSortBy] = useState<LibrarySort>('added')
  const [searchQuery, setSearchQuery] = useState('')

  const [guestProgressMap, setGuestProgressMap] = useState<Record<string, ScenarioProgressInfo>>({})

  useEffect(() => {
    const sync = () => {
      setGuestProgressMap(guestProgressToScenarioMap(readGuestScenarioProgress()))
    }
    sync()
    window.addEventListener('storage', sync)
    window.addEventListener('guest-scenario-progress', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('guest-scenario-progress', sync)
    }
  }, [])

  const mergedProgress = useMemo(() => {
    if (isAuthenticated) return progressByScenario
    return { ...guestProgressMap, ...progressByScenario }
  }, [isAuthenticated, progressByScenario, guestProgressMap])

  const filteredScenarios = useMemo(() => {
    const filtered = scenarios.filter((scenario) => {
      const specialtyMatch =
        selectedSpecialty === SPECIALTY_FILTER_ALL || scenario.specialty === selectedSpecialty
      const difficultyMatch = selectedDifficulty === 'all' || scenario.difficulty === selectedDifficulty
      const status = mergedProgress[scenario.id]?.status ?? 'not_started'
      const statusMatch = statusFilter === 'all' || statusFilter === 'recommended' || status === statusFilter
      const recommendedMatch =
        statusFilter !== 'recommended' ||
        (recommendedId ? scenario.id === recommendedId : status === 'not_started' && scenario.difficulty === 'Beginner')
      const searchMatch = matchesSearch(scenario, searchQuery)
      return specialtyMatch && difficultyMatch && statusMatch && recommendedMatch && searchMatch
    })
    return sortLibraryCards(filtered, sortBy, mergedProgress, recommendedId)
  }, [scenarios, selectedSpecialty, selectedDifficulty, statusFilter, sortBy, searchQuery, mergedProgress, recommendedId])

  const { free: freeOrdered, locked: lockedOrdered } = useMemo(() => {
    const split = orderWithFreeCasesFirst(filteredScenarios)
    return {
      free: sortLibraryCards(split.free, sortBy, mergedProgress, recommendedId),
      locked: sortLibraryCards(split.locked, sortBy, mergedProgress, recommendedId),
    }
  }, [filteredScenarios, sortBy, mergedProgress, recommendedId])

  const showUnlockMessage =
    !isAuthenticated && freeOrdered.length > 0 && lockedOrdered.length > 0

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <SimulatorHelpButton libraryPage />

      <div className="mb-8">
        <p className="medcess-section-label mb-2">{APP_NAME}</p>
        <h1 className="medcess-display mb-2 text-3xl text-primary-900 dark:text-white">Choose what to play</h1>
        <p className="mb-2 max-w-2xl text-lg text-slate-700">Pick a case, work the clues, and see your score.</p>
        <p className="text-sm text-slate-600 mb-8 max-w-2xl">
          You&apos;ll ask questions, gather clues, order tests, and make the call — then see how you did.
        </p>

        <div className="flex flex-col gap-4 mb-6">
          <div>
            <label htmlFor="case-search" className="mb-2 block text-sm font-bold text-primary-900 dark:text-primary-100">
              Search cases
            </label>
            <input
              id="case-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Title, specialty, keywords…"
              className="medcess-input"
              autoComplete="off"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <SpecialtyFilter value={selectedSpecialty} onChange={setSelectedSpecialty} />
            </div>

            <div className="flex-1">
              <label htmlFor="difficulty" className="mb-2 block text-sm font-bold text-primary-900 dark:text-primary-100">
                Difficulty
              </label>
              <select
                id="difficulty"
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value as ScenarioDifficulty | 'all')}
                className="medcess-input"
              >
                <option value="all">All difficulties</option>
                <option value="Beginner">Easy (Beginner)</option>
                <option value="Intermediate">Medium (Intermediate)</option>
                <option value="Advanced">Hard (Advanced)</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <label htmlFor="case-status" className="mb-2 block text-sm font-bold text-primary-900 dark:text-primary-100">
                Status
              </label>
              <select
                id="case-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="medcess-input"
              >
                <option value="all">All cases</option>
                <option value="not_started">Not started</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="recommended">Recommended cases</option>
              </select>
            </div>
            <div className="flex-1">
              <label htmlFor="case-sort" className="mb-2 block text-sm font-bold text-primary-900 dark:text-primary-100">
                Sort
              </label>
              <select
                id="case-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as LibrarySort)}
                className="medcess-input"
              >
                <option value="added">Recently added</option>
                <option value="difficulty">Difficulty</option>
                <option value="recommended">Recommended</option>
                <option value="xp">Highest available XP</option>
                <option value="completed">Previously completed</option>
              </select>
            </div>
          </div>
        </div>

        <p className="text-sm text-gray-600">
          Showing {filteredScenarios.length} of {scenarios.length} scenarios
        </p>
      </div>

      {filteredScenarios.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500">
            No cases match these filters on {APP_NAME}. Try widening specialty, difficulty, or search.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {freeOrdered.map((scenario) => (
            <ScenarioCard
              key={scenario.id}
              card={scenario}
              progress={mergedProgress[scenario.id]}
              sessionReady={sessionReady}
              sessionStatus={status}
              isAuthenticated={isAuthenticated}
            />
          ))}

          {showUnlockMessage ? (
            <div className="col-span-1 md:col-span-2 lg:col-span-3 my-2">
              <div className="rounded-xl border border-primary-200/80 bg-primary-50/90 px-4 py-4 sm:px-6 sm:py-5 text-center">
                <p className="text-sm sm:text-base text-slate-800 leading-relaxed max-w-3xl mx-auto">
                  Complete the free cases and create an account to unlock more specialties and advanced patient
                  scenarios.
                </p>
              </div>
            </div>
          ) : null}

          {lockedOrdered.map((scenario) => (
            <ScenarioCard
              key={scenario.id}
              card={scenario}
              progress={mergedProgress[scenario.id]}
              sessionReady={sessionReady}
              sessionStatus={status}
              isAuthenticated={isAuthenticated}
            />
          ))}
        </div>
      )}
    </div>
  )
}
