'use client'

import { useState, useEffect, useCallback } from 'react'
import { useSession } from 'next-auth/react'
import type { MedicalTerm } from '@/src/types/medicalTerm'
import { getMedicalTermById, lookupMedicalTerm, normalizeLookupKey } from '@/src/lib/medicalTerms'
import {
  loadVocabStorage,
  persistVocabStorage,
  removeSavedTerm,
  toggleMastered,
  type VocabStorageV2,
} from '@/src/lib/vocabStorage'
import { isPlaceholderVocabDefinition } from '@/src/lib/vocabDefinitionQuality'
import { normalizeVocabTerm } from '@/lib/vocabNormalize'

export type VocabSaveResult = 'saved' | 'auth' | 'invalid' | 'failed'

export type EnrichedSavedTerm = {
  saved: import('@/src/types/medicalTerm').SavedVocabTerm
  term: MedicalTerm | null
}

type ApiVocabRow = {
  id: string
  term: string
  definition: string
  createdAt: string
  scenarioId?: string | null
  scenarioTitle?: string | null
}

function apiRowToSaved(row: ApiVocabRow): import('@/src/types/medicalTerm').SavedVocabTerm {
  const key = normalizeVocabTerm(row.term)
  const lookup = lookupMedicalTerm(key) || lookupMedicalTerm(row.term)
  const termId = lookup?.id ?? `norm:${key}`
  return {
    id: row.id,
    termId,
    savedAt: row.createdAt,
    mastered: false,
    sourceLabel: row.term,
    sourceDefinition: row.definition,
    scenarioId: row.scenarioId ?? null,
    scenarioTitle: row.scenarioTitle ?? null,
  }
}

export function savedTermMatches(
  saved: import('@/src/types/medicalTerm').SavedVocabTerm,
  term: Pick<MedicalTerm, 'id' | 'term' | 'normalizedTerm' | 'synonyms'>
): boolean {
  if (saved.termId === term.id) return true
  const keys = new Set(
    [term.term, term.normalizedTerm, ...(term.synonyms ?? [])]
      .map((value) => normalizeVocabTerm(value))
      .filter(Boolean)
  )
  const label = normalizeVocabTerm(saved.sourceLabel || '')
  if (label && keys.has(label)) return true
  if (saved.termId.startsWith('norm:')) {
    const key = normalizeVocabTerm(saved.termId.slice('norm:'.length))
    if (key && keys.has(key)) return true
  }
  return false
}

export function useVocabStore() {
  const { status } = useSession()
  const isAuthed = status === 'authenticated'

  const [data, setData] = useState<VocabStorageV2>(() => ({
    version: 2,
    saved: [],
    stats: { totalSaved: 0, mastered: 0 },
  }))
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    if (status === 'loading') return

    if (isAuthed) {
      let cancelled = false
      fetch('/api/vocab')
        .then((r) => {
          if (!r.ok) throw new Error('vocab fetch failed')
          return r.json() as Promise<ApiVocabRow[]>
        })
        .then((rows) => {
          if (cancelled) return
          const local = loadVocabStorage()
          const saved = rows.map(apiRowToSaved)
          setData({
            version: 2,
            saved,
            stats: {
              ...local.stats,
              totalSaved: saved.length,
              mastered: saved.filter((s) => s.mastered).length,
            },
          })
          setIsLoaded(true)
        })
        .catch(() => {
          if (!cancelled) {
            setData((prev) => ({ ...prev, saved: [], stats: { ...prev.stats, totalSaved: 0, mastered: 0 } }))
            setIsLoaded(true)
          }
        })
      return () => {
        cancelled = true
      }
    }

    setData(loadVocabStorage())
    setIsLoaded(true)
  }, [isAuthed, status])

  useEffect(() => {
    if (!isLoaded || isAuthed) return
    persistVocabStorage(data)
  }, [data, isLoaded, isAuthed])

  const saveMedicalTerm = useCallback(
    async (term: MedicalTerm, context?: { scenarioId?: string }): Promise<VocabSaveResult> => {
      if (!isAuthed) return 'auth'

      const definition = term.shortDefinition || term.definition
      if (isPlaceholderVocabDefinition(definition)) return 'invalid'

      let res: Response
      try {
        res = await fetch('/api/vocab', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            term: term.term,
            definition,
            scenarioId: context?.scenarioId,
          }),
        })
      } catch {
        return 'failed'
      }

      if (res.status === 401) return 'auth'
      if (!res.ok) return 'failed'

      const row = (await res.json()) as ApiVocabRow
      const base = apiRowToSaved(row)
      const saved: import('@/src/types/medicalTerm').SavedVocabTerm = {
        ...base,
        termId: term.id,
        sourceLabel: normalizeVocabTerm(term.term) || term.term,
        sourceDefinition: definition,
      }

      setData((prev) => {
        const rest = prev.saved.filter((savedRow) => savedRow.id !== saved.id && !savedTermMatches(savedRow, term))
        const nextSaved = [saved, ...rest]
        return {
          ...prev,
          saved: nextSaved,
          stats: {
            ...prev.stats,
            totalSaved: nextSaved.length,
            mastered: nextSaved.filter((s) => s.mastered).length,
          },
        }
      })

      return 'saved'
    },
    [isAuthed]
  )

  const hasTermId = useCallback(
    (termId: string): boolean => {
      const term = getMedicalTermById(termId)
      return data.saved.some((saved) =>
        term ? savedTermMatches(saved, term) : saved.termId === termId
      )
    },
    [data.saved]
  )

  const hasSavedTerm = useCallback(
    (term: MedicalTerm): boolean => data.saved.some((saved) => savedTermMatches(saved, term)),
    [data.saved]
  )

  const remove = useCallback(
    async (savedId: string) => {
      if (isAuthed) {
        const res = await fetch(`/api/vocab?id=${encodeURIComponent(savedId)}`, { method: 'DELETE' })
        if (!res.ok) return
      }
      setData((prev) => removeSavedTerm(prev, savedId))
    },
    [isAuthed]
  )

  const removeByTermId = useCallback((termId: string) => {
    setData((prev) => ({
      ...prev,
      saved: prev.saved.filter((s) => s.termId !== termId),
    }))
  }, [])

  const setMastered = useCallback((savedId: string) => {
    setData((prev) => toggleMastered(prev, savedId))
  }, [])

  const list = useCallback((): EnrichedSavedTerm[] => {
    return [...data.saved]
      .sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime())
      .map((saved) => {
        let term = getMedicalTermById(saved.termId) ?? null
        if (!term && saved.sourceLabel) {
          term = lookupMedicalTerm(saved.sourceLabel) ?? null
        }
        if (!term && saved.termId && !saved.termId.startsWith('db:')) {
          term = lookupMedicalTerm(saved.termId) ?? null
        }
        return { saved, term }
      })
  }, [data.saved])

  const getByTermId = useCallback(
    (termId: string) => {
      return data.saved.find((s) => s.termId === termId)
    },
    [data.saved]
  )

  const updateStats = useCallback((patch: Partial<VocabStorageV2['stats']>) => {
    setData((prev) => ({
      ...prev,
      stats: { ...prev.stats, ...patch },
    }))
  }, [])

  const recordQuizComplete = useCallback(() => {
    setData((prev) => ({
      ...prev,
      stats: {
        ...prev.stats,
        quizAttempts: (prev.stats.quizAttempts ?? 0) + 1,
        lastQuizAt: new Date().toISOString(),
      },
    }))
  }, [])

  return {
    saveMedicalTerm,
    hasTermId,
    hasSavedTerm,
    remove,
    removeByTermId,
    setMastered,
    list,
    getByTermId,
    updateStats,
    recordQuizComplete,
    isLoaded,
    count: data.saved.length,
    masteredCount: data.saved.filter((s) => s.mastered).length,
    stats: data.stats,
    isAuthed,
    canSave: isAuthed,
  }
}
