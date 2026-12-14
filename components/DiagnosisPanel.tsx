'use client'

import { useState, useMemo, useEffect } from 'react'
import { Scenario } from '@/data/scenarios'
import { diagnosisCatalog, DxCategory, DiagnosisItem } from '@/data/diagnosisCatalog'
import { resolveDx, checkMissingMustNotMiss } from '@/lib/dxEngine'
import { groupCatalogByCategory } from '@/lib/groupCatalogByCategory'
import VocabText from './VocabText'
import NextStepGuidance from './ux/NextStepGuidance'
import { getScenarioSectionGuidanceLine } from './ux/ScenarioSectionHeader'
import CatalogBrowseLayout, { CatalogPhoneBrowse } from './catalog/CatalogBrowseLayout'
import CatalogCategorySidebar from './catalog/CatalogCategorySidebar'
import CatalogSectionHeader from './catalog/CatalogSectionHeader'

type DifferentialItem = {
  dxId: string
  rank: number
  confidence: 'High' | 'Medium' | 'Low'
  note?: string
}

type Props = {
  scenario: Scenario
  differential?: DifferentialItem[]
  finalDxId?: string | null
  onDifferentialUpdate?: (differential: DifferentialItem[]) => void
  onFinalDxUpdate?: (finalDxId: string | null) => void
  onSubmit: (data: {
    differentialDetailed: DifferentialItem[]
    finalDxId: string | null
    missingMustNotMiss: string[]
  }) => void
  onTermClick?: (term: string) => void
  onTermSave?: (term: string) => void
}

const CATEGORIES: DxCategory[] = [
  'Cardiac', 'Pulmonary', 'Neurology', 'GI', 'Infectious',
  'Endocrine', 'Renal', 'Hematology', 'Psych', 'MSK', 'Other',
]

export default function DiagnosisPanel({
  scenario,
  differential: initialDifferential = [],
  finalDxId: initialFinalDxId = null,
  onDifferentialUpdate,
  onFinalDxUpdate,
  onSubmit,
  onTermClick,
  onTermSave,
}: Props) {
  const [selectedCategory, setSelectedCategory] = useState<DxCategory | 'All'>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [commonOnly, setCommonOnly] = useState(false)
  const [differential, setDifferential] = useState<DifferentialItem[]>(initialDifferential)
  const [finalDxId, setFinalDxId] = useState<string | null>(initialFinalDxId)

  useEffect(() => {
    setDifferential(initialDifferential)
  }, [initialDifferential])

  useEffect(() => {
    setFinalDxId(initialFinalDxId)
  }, [initialFinalDxId])

  const differentialIds = useMemo(() => new Set(differential.map((d) => d.dxId)), [differential])

  const filteredDiagnoses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return diagnosisCatalog.filter((dx) => {
      const categoryMatch = selectedCategory === 'All' || dx.category === selectedCategory
      const searchMatch =
        q === '' ||
        dx.name.toLowerCase().includes(q) ||
        dx.brief.toLowerCase().includes(q) ||
        dx.typicalClues.some((clue) => clue.toLowerCase().includes(q))
      const commonMatch = !commonOnly || dx.common
      const notInDifferential = !differentialIds.has(dx.id)

      return categoryMatch && searchMatch && commonMatch && notInDifferential
    })
  }, [selectedCategory, searchQuery, commonOnly, differentialIds])

  const groupedDiagnoses = useMemo(
    () => groupCatalogByCategory(filteredDiagnoses, CATEGORIES, selectedCategory === 'All'),
    [filteredDiagnoses, selectedCategory]
  )

  const handleAddToDifferential = (dxId: string) => {
    if (differentialIds.has(dxId)) return

    const newRank = differential.length + 1
    const newDifferential = [
      ...differential,
      {
        dxId,
        rank: newRank,
        confidence: 'Medium' as const,
        note: '',
      },
    ]
    setDifferential(newDifferential)
    onDifferentialUpdate?.(newDifferential)
  }

  const handleRemoveFromDifferential = (dxId: string) => {
    const filtered = differential.filter((d) => d.dxId !== dxId)
    const reRanked = filtered.map((d, idx) => ({ ...d, rank: idx + 1 }))
    setDifferential(reRanked)
    onDifferentialUpdate?.(reRanked)
    if (finalDxId === dxId) {
      setFinalDxId(null)
      onFinalDxUpdate?.(null)
    }
  }

  const handleMoveRank = (dxId: string, direction: 'up' | 'down') => {
    const index = differential.findIndex((d) => d.dxId === dxId)
    if (index === -1) return

    const newIndex = direction === 'up' ? index - 1 : index + 1
    if (newIndex < 0 || newIndex >= differential.length) return

    const newDifferential = [...differential]
    ;[newDifferential[index], newDifferential[newIndex]] = [
      newDifferential[newIndex],
      newDifferential[index],
    ]

    const reRanked = newDifferential.map((d, idx) => ({ ...d, rank: idx + 1 }))
    setDifferential(reRanked)
    onDifferentialUpdate?.(reRanked)
  }

  const handleUpdateConfidence = (dxId: string, confidence: 'High' | 'Medium' | 'Low') => {
    const updated = differential.map((d) => (d.dxId === dxId ? { ...d, confidence } : d))
    setDifferential(updated)
    onDifferentialUpdate?.(updated)
  }

  const handleUpdateNote = (dxId: string, note: string) => {
    const updated = differential.map((d) => (d.dxId === dxId ? { ...d, note } : d))
    setDifferential(updated)
    onDifferentialUpdate?.(updated)
  }

  const handleSubmit = () => {
    if (finalDxId) {
      const missingMustNotMiss = checkMissingMustNotMiss(
        differential.map((d) => d.dxId),
        scenario.requiredMustNotMiss
      )

      onSubmit({
        differentialDetailed: differential,
        finalDxId,
        missingMustNotMiss,
      })
    }
  }

  const sortedDifferential = [...differential].sort((a, b) => a.rank - b.rank)
  const missingMustNotMiss = checkMissingMustNotMiss(
    differential.map((d) => d.dxId),
    scenario.requiredMustNotMiss
  )

  const desktopList = groupedDiagnoses.map((group) => (
    <div key={group.category || 'all'}>
      {group.category ? <CatalogSectionHeader title={group.category} /> : null}
      <div className="space-y-3">
        {group.items.map((dx: DiagnosisItem) => (
          <div
            key={dx.id}
            className="rounded-lg border-2 border-gray-200 bg-white p-4 transition-colors hover:border-primary-200 dark:border-[#14345C] dark:bg-[#0a1f3d] dark:hover:border-primary-600"
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <h3 className="font-medium text-gray-900 dark:text-[#F8FAFC]">{dx.name}</h3>
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-[#14345C] dark:text-[#CBD5E1]">
                    {dx.category}
                  </span>
                  {dx.common && (
                    <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                      Common
                    </span>
                  )}
                </div>
                <p className="mb-1 text-sm text-gray-600 dark:text-[#CBD5E1]">
                  <VocabText text={dx.brief} onTermClick={onTermClick} onTermSave={onTermSave} />
                </p>
                <p className="text-xs text-gray-500 dark:text-[#94a3b8]">
                  Clues: {dx.typicalClues.join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAddToDifferential(dx.id)}
                className="ml-4 whitespace-nowrap rounded-md bg-primary-600 px-4 py-2 text-sm text-white transition hover:bg-primary-700"
              >
                Add to DDx
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  ))

  const phoneList = groupedDiagnoses.map((group) => (
    <div key={group.category || 'all'}>
      {group.category ? <CatalogSectionHeader title={group.category} /> : null}
      <ul className="divide-y divide-slate-200 dark:divide-medcess-dark-border">
        {group.items.map((dx: DiagnosisItem) => (
          <li key={dx.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-words text-sm font-semibold text-slate-950 dark:text-slate-100">{dx.name}</h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {dx.category}{dx.common && ' · Common'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAddToDifferential(dx.id)}
                className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-primary-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
              >
                Add to DDx
              </button>
            </div>
            <p className="mt-1 break-words text-sm text-slate-700 dark:text-slate-200">
              <VocabText text={dx.brief} onTermClick={onTermClick} onTermSave={onTermSave} />
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Clues: {dx.typicalClues.join(', ')}
            </p>
          </li>
        ))}
      </ul>
    </div>
  ))

  return (
    <div className="case-panel">
      <div className="min-[1100px]:hidden">
        <h2 className="medcess-display mb-3 text-xl text-slate-950 dark:text-slate-100">Make your diagnosis</h2>
        <CatalogPhoneBrowse
          categories={CATEGORIES}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          commonOnly={commonOnly}
          onCommonChange={setCommonOnly}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search diagnoses..."
          emptyMessage="No diagnoses found"
          isEmpty={filteredDiagnoses.length === 0}
          list={phoneList}
        />
      </div>

      <div className="hidden min-[1100px]:block">
        <p className="mb-4 text-sm leading-relaxed text-slate-600 dark:text-[#CBD5E1]">
          Build a ranked differential, then choose one final diagnosis. Your picks shape the feedback you&apos;ll see
          next.
        </p>
        <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-[#F8FAFC]">Make your diagnosis</h2>
        <CatalogBrowseLayout
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search diagnoses..."
          emptyMessage="No diagnoses found"
          isEmpty={filteredDiagnoses.length === 0}
          sidebar={
            <CatalogCategorySidebar
              categories={CATEGORIES}
              selected={selectedCategory}
              onSelect={setSelectedCategory}
              footer={
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={commonOnly}
                    onChange={(event) => setCommonOnly(event.target.checked)}
                    className="mr-2"
                  />
                  <span className="text-sm text-gray-700 dark:text-[#CBD5E1]">Common only</span>
                </label>
              }
            />
          }
          list={desktopList}
        />
      </div>

      {differential.length > 0 && (
        <div className="mt-6 border-t border-gray-200 dark:border-[#14345C] pt-6">
          <h3 className="text-md font-semibold text-gray-900 dark:text-[#F8FAFC] mb-4">
            Your Differential Diagnosis (Ranked)
          </h3>

          {missingMustNotMiss.length > 0 && (
            <div className="mb-4 p-3 bg-yellow-50 dark:bg-amber-950/40 border border-yellow-200 dark:border-amber-800/50 rounded-lg">
              <p className="text-sm text-yellow-800 dark:text-amber-200 font-medium mb-1">Must-not-miss to consider:</p>
              <p className="text-xs text-yellow-700 dark:text-amber-300/90 mb-2">
                These are dangerous diagnoses that should be considered in your differential, even if you rule them
                out. Good clinical practice requires evaluating them for chest pain cases.
              </p>
              <ul className="text-sm text-yellow-700 dark:text-amber-300/90 list-disc list-inside">
                {missingMustNotMiss.map((dxId) => {
                  const dx = diagnosisCatalog.find((d) => d.id === dxId)
                  return <li key={dxId}>{dx?.name || dxId}</li>
                })}
              </ul>
            </div>
          )}

          <div className="space-y-3">
            {sortedDifferential.map((item) => {
              const dx = diagnosisCatalog.find((d) => d.id === item.dxId)
              const resolved = resolveDx(scenario, item.dxId)
              const isFinal = finalDxId === item.dxId

              return (
                <div
                  key={item.dxId}
                  className={`rounded-lg border-2 p-4 transition-colors ${
                    isFinal
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                      : resolved.yield === 'correct'
                        ? 'border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-950/40'
                        : resolved.yield === 'reasonable'
                          ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40'
                          : resolved.yield === 'dangerous-miss'
                            ? 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40'
                            : 'border-gray-200 dark:border-[#14345C] bg-gray-50 dark:bg-[#0a1f3d]'
                  }`}
                >
                  <div className="mb-2 flex items-start justify-between">
                    <div className="flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="font-bold text-gray-700 dark:text-[#CBD5E1]">#{item.rank}</span>
                        <span className="font-medium text-gray-900 dark:text-[#F8FAFC]">{dx?.name}</span>
                        {isFinal && (
                          <span className="px-2 py-0.5 bg-green-100 dark:bg-green-950/50 text-green-700 dark:text-green-300 text-xs rounded">
                            Final diagnosis
                          </span>
                        )}
                      </div>
                      {resolved.explanation ? (
                        <p
                          className="text-xs text-gray-600 dark:text-[#CBD5E1] mb-2 vocab-simplify-block"
                          data-vocab-mode="simplify"
                        >
                          {resolved.explanation}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleMoveRank(item.dxId, 'up')}
                        disabled={item.rank === 1}
                        aria-label="Move diagnosis up"
                        className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-700 hover:bg-gray-200 disabled:opacity-50 dark:bg-[#14345C] dark:text-[#CBD5E1] dark:hover:bg-[#1e4a7a]"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveRank(item.dxId, 'down')}
                        disabled={item.rank === differential.length}
                        aria-label="Move diagnosis down"
                        className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-700 hover:bg-gray-200 disabled:opacity-50 dark:bg-[#14345C] dark:text-[#CBD5E1] dark:hover:bg-[#1e4a7a]"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFromDifferential(item.dxId)}
                        className="rounded bg-red-100 px-2 py-1 text-xs text-red-700 hover:bg-red-200 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-900/50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-[#CBD5E1] mb-1">
                        Confidence
                      </label>
                      <select
                        aria-label="Confidence"
                        value={item.confidence}
                        onChange={(e) =>
                          handleUpdateConfidence(item.dxId, e.target.value as 'High' | 'Medium' | 'Low')
                        }
                        className="w-full rounded border border-gray-300 px-2 py-1 text-sm dark:border-[#14345C] dark:bg-[#020817] dark:text-[#F8FAFC]"
                      >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-[#CBD5E1] mb-1">
                        Reasoning Note (optional)
                      </label>
                      <input
                        type="text"
                        aria-label="Reasoning note"
                        value={item.note || ''}
                        onChange={(e) => handleUpdateNote(item.dxId, e.target.value)}
                        placeholder="(e.g., Chest pain radiating to arm, elevated troponin)"
                        className="w-full rounded border border-gray-300 px-2 py-1 text-sm dark:border-[#14345C] dark:bg-[#020817] dark:text-[#F8FAFC]"
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="mt-6 border-t border-gray-200 dark:border-[#14345C] pt-6">
        <h3 className="text-md font-semibold text-gray-900 dark:text-[#F8FAFC] mb-4">Final diagnosis</h3>
        {differential.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-[#94a3b8]">Add diagnoses to the differential first.</p>
        ) : (
          <div className="space-y-2">
            {sortedDifferential.map((item) => {
              const dx = diagnosisCatalog.find((d) => d.id === item.dxId)
              const isFinal = finalDxId === item.dxId
              return (
                <label
                  key={item.dxId}
                  className={`flex cursor-pointer items-start rounded-lg border-2 p-4 transition-colors ${
                    isFinal
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                      : 'border-gray-200 dark:border-[#14345C] bg-white dark:bg-[#0a1f3d] hover:border-primary-200 dark:hover:border-primary-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="final-diagnosis"
                    checked={isFinal}
                    onChange={() => {
                      setFinalDxId(item.dxId)
                      onFinalDxUpdate?.(item.dxId)
                    }}
                    className="mt-1 mr-3"
                  />
                  <div className="flex-1">
                    <span className="text-sm text-gray-900 dark:text-[#F8FAFC] font-medium">
                      #{item.rank} - {dx?.name}
                    </span>
                    {item.confidence && (
                      <span className="ml-2 px-2 py-0.5 bg-gray-100 dark:bg-[#14345C] text-gray-700 dark:text-[#CBD5E1] text-xs rounded">
                        {item.confidence} confidence
                      </span>
                    )}
                    {item.note && (
                      <p className="text-xs text-gray-600 dark:text-[#CBD5E1] mt-1">Note: {item.note}</p>
                    )}
                  </div>
                </label>
              )
            })}
          </div>
        )}
      </div>

      <div className="mt-6 mx-auto flex w-full max-w-xl justify-center px-2">
        <NextStepGuidance
          compact
          showHeading={false}
          centered
          action={
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!finalDxId || differential.length === 0}
              className="btn-press w-full rounded-lg px-6 py-3 bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition font-semibold"
            >
              Next step
            </button>
          }
        >
          {getScenarioSectionGuidanceLine('diagnosis')}
        </NextStepGuidance>
      </div>
    </div>
  )
}
