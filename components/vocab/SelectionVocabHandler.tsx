'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import type { MedicalTerm } from '@/src/types/medicalTerm'
import { lookupMedicalTerm, normalizeLookupKey } from '@/src/lib/medicalTerms'
import { fetchVocabDefinition } from '@/src/lib/fetchVocabDefinition'
import { fetchResultExplanation } from '@/src/lib/fetchResultExplanation'
import { medicalTermLikeToMedicalTerm } from '@/src/lib/aiTermToMedicalTerm'
import { getScrollableAncestors } from '@/src/lib/scrollAnchor'
import {
  getSelectionContextFromRange,
  isSelectionValidForMode,
  type SelectionContext,
  type SelectionMode,
} from '@/src/lib/vocabSelectionContext'
import MedicalTermPopover from '@/components/vocab/MedicalTermPopover'
import { useVocabStore } from '@/lib/useVocabStore'
import { isPlaceholderVocabDefinition } from '@/src/lib/vocabDefinitionQuality'
import { VOCAB_LOOKUP_EVENT, type VocabLookupDetail } from '@/lib/vocabLookup'

function isInsideInput(node: Node | null): boolean {
  if (!node) return false
  if (node.nodeType === Node.TEXT_NODE) return isInsideInput(node.parentElement)
  if (node.nodeType === Node.ELEMENT_NODE) {
    const element = node as HTMLElement
    const tag = element.tagName?.toLowerCase()
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
    if (element.isContentEditable) return true
    if (element.closest('input, textarea, select, [contenteditable="true"]')) return true
  }
  return false
}

function isInsidePopover(node: Node | null): boolean {
  if (!node) return false
  const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element)
  return Boolean(el?.closest('[data-vocab-popover], [data-vocab-lookup]'))
}

function isAIGeneratedTerm(term: MedicalTerm | null): boolean {
  if (!term) return false
  return term.id.startsWith('ai:')
}

type LiveSelection = {
  raw: string
  ctx: SelectionContext
  range: Range
}

export default function SelectionVocabHandler() {
  const [selectedText, setSelectedText] = useState<string | null>(null)
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number } | null>(null)
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('vocab')
  const [medicalTerm, setMedicalTerm] = useState<MedicalTerm | null>(null)
  const [simplifyExplanation, setSimplifyExplanation] = useState<string | null>(null)
  const [isLoadingAI, setIsLoadingAI] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [placement, setPlacement] = useState<'anchor' | 'dock'>('anchor')
  const [dockBottom, setDockBottom] = useState(0)
  const [lookupPending, setLookupPending] = useState(false)

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rangeRef = useRef<Range | null>(null)
  const contextRef = useRef<SelectionContext | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const gestureAtRef = useRef(0)
  const lookupOpenRef = useRef(false)
  const lookupKeyRef = useRef('')

  const { saveMedicalTerm, hasSavedTerm, isLoaded, canSave: sessionCanSave } = useVocabStore()
  const [saveError, setSaveError] = useState<string | null>(null)
  const [authOverride, setAuthOverride] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const handleClose = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    lookupOpenRef.current = false
    lookupKeyRef.current = ''
    setLookupPending(false)
    setSelectedText(null)
    setSelectionPosition(null)
    setSelectionMode('vocab')
    setMedicalTerm(null)
    setSimplifyExplanation(null)
    setIsLoadingAI(false)
    setAiError(null)
    setFromCache(false)
    setSaveError(null)
    setAuthOverride(null)
    setIsSaving(false)
    rangeRef.current = null
    contextRef.current = null
    window.getSelection()?.removeAllRanges()
  }, [])

  const runLookup = useCallback((trimmed: string, ctx: SelectionContext) => {
    setLookupPending(false)
    abortRef.current?.abort()
    const lookupKey = normalizeLookupKey(trimmed)
    setAiError(null)
    setSimplifyExplanation(null)
    setMedicalTerm(null)
    setFromCache(false)
    setSaveError(null)

    if (ctx.mode === 'simplify') {
      setIsLoadingAI(true)
      const ac = new AbortController()
      abortRef.current = ac
      fetchResultExplanation(trimmed, {
        signal: ac.signal,
        contextSentence: ctx.contextSentence,
        caseId: ctx.caseId,
        source: ctx.source,
      })
        .then((result) => {
          if (ac.signal.aborted) return
          setSimplifyExplanation(result.explanation)
          setIsLoadingAI(false)
          setAiError(null)
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return
          setIsLoadingAI(false)
          setAiError(error instanceof Error ? error.message : 'Could not simplify this text.')
        })
      return
    }

    const local = lookupMedicalTerm(lookupKey)
    if (local) {
      setMedicalTerm(local)
      setIsLoadingAI(false)
      return
    }

    setIsLoadingAI(true)
    const ac = new AbortController()
    abortRef.current = ac
    fetchVocabDefinition(lookupKey, {
      signal: ac.signal,
      contextSentence: ctx.contextSentence,
      caseId: ctx.caseId,
    })
      .then((result) => {
        if (ac.signal.aborted) return
        const key = lookupKey.trim().toLowerCase().replace(/\s+/g, ' ')
        setMedicalTerm(medicalTermLikeToMedicalTerm(result, key))
        setFromCache(result.cached)
        setIsLoadingAI(false)
        setAiError(null)
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setIsLoadingAI(false)
        setAiError(error instanceof Error ? error.message : 'Could not load definition.')
      })
  }, [])

  const showLookup = useCallback(
    (trimmed: string, ctx: SelectionContext, position: { x: number; y: number } | null) => {
      const key = `${ctx.mode}|${ctx.caseId ?? ''}|${trimmed}`
      contextRef.current = ctx
      setSelectionPosition(position ?? { x: window.innerWidth / 2, y: 80 })
      if (lookupOpenRef.current && lookupKeyRef.current === key) return
      lookupKeyRef.current = key
      lookupOpenRef.current = true
      setLookupPending(true)
      setSelectedText(trimmed)
      setSelectionMode(ctx.mode)
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = setTimeout(() => runLookup(trimmed, ctx), 280)
    },
    [runLookup]
  )

  const readLiveSelection = useCallback((): LiveSelection | null => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
    const range = selection.getRangeAt(0)
    if (isInsideInput(range.commonAncestorContainer) || isInsidePopover(range.commonAncestorContainer)) {
      return null
    }
    const raw = selection.toString()
    const ctx = getSelectionContextFromRange(range)
    if (!isSelectionValidForMode(raw, ctx.mode)) return null
    return { raw: raw.trim(), ctx, range }
  }, [])

  const captureLive = useCallback(
    (live: LiveSelection) => {
      try {
        rangeRef.current = live.range.cloneRange()
      } catch {
        return
      }
      const rect = live.range.getBoundingClientRect()
      showLookup(live.raw, live.ctx, {
        x: rect.left + rect.width / 2,
        y: rect.top,
      })
    },
    [showLookup]
  )

  useEffect(() => {
    const media = window.matchMedia('(pointer: coarse), (max-width: 767px)')
    const apply = () => setPlacement(media.matches ? 'dock' : 'anchor')
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [])

  useEffect(() => {
    const onSelectionChange = () => {
      const live = readLiveSelection()
      if (live) {
        if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current)
        gestureAtRef.current = Date.now()
        captureLive(live)
        return
      }
      if (!lookupOpenRef.current) return
      if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current)
      collapseTimerRef.current = setTimeout(() => {
        const again = readLiveSelection()
        if (again) captureLive(again)
      }, 700)
    }

    const onPointerUp = () => {
      const live = readLiveSelection()
      if (!live) return
      gestureAtRef.current = Date.now()
      captureLive(live)
    }

    document.addEventListener('selectionchange', onSelectionChange)
    document.addEventListener('pointerup', onPointerUp)
    return () => {
      document.removeEventListener('selectionchange', onSelectionChange)
      document.removeEventListener('pointerup', onPointerUp)
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
      if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current)
    }
  }, [captureLive, readLiveSelection])

  useEffect(() => {
    const onLookup = (event: Event) => {
      const detail = (event as CustomEvent<VocabLookupDetail>).detail
      const text = detail?.text?.trim()
      if (!text) return
      const ctx: SelectionContext = {
        mode: detail.mode === 'simplify' ? 'simplify' : 'vocab',
        caseId: detail.caseId,
        source: detail.source,
        contextSentence: text,
      }
      if (!isSelectionValidForMode(text, ctx.mode)) return
      rangeRef.current = null
      showLookup(text, ctx, { x: window.innerWidth / 2, y: 96 })
    }
    window.addEventListener(VOCAB_LOOKUP_EVENT, onLookup)
    return () => window.removeEventListener(VOCAB_LOOKUP_EVENT, onLookup)
  }, [showLookup])

  useEffect(() => {
    if (!selectedText || placement !== 'dock') {
      document.documentElement.style.removeProperty('--vocab-dock-offset')
      setDockBottom(0)
      return
    }
    const update = () => {
      const viewport = window.visualViewport
      const keyboard = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
      setDockBottom(keyboard)
      document.documentElement.style.setProperty('--vocab-dock-offset', `${keyboard + 148}px`)
    }
    update()
    window.visualViewport?.addEventListener('resize', update)
    window.visualViewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      window.visualViewport?.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      document.documentElement.style.removeProperty('--vocab-dock-offset')
    }
  }, [selectedText, placement])

  useEffect(() => {
    if (!selectedText || !rangeRef.current || placement === 'dock') return

    let raf = 0
    const schedule = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const range = rangeRef.current
        if (!range) return
        try {
          const rect = range.getBoundingClientRect()
          if (rect.width === 0 && rect.height === 0) return
          setSelectionPosition({ x: rect.left + rect.width / 2, y: rect.top })
        } catch {
          /* Keep the last lookup if the range was dropped. */
        }
      })
    }

    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    const scrollEls = getScrollableAncestors(rangeRef.current.commonAncestorContainer)
    scrollEls.forEach((el) => el.addEventListener('scroll', schedule, { passive: true }))
    schedule()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      scrollEls.forEach((el) => el.removeEventListener('scroll', schedule))
    }
  }, [selectedText, placement])

  useEffect(() => {
    const onClickCapture = (event: MouseEvent) => {
      if (Date.now() - gestureAtRef.current > 450) return
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('[data-vocab-popover], [data-vocab-lookup], [data-daily-guess], input, textarea, select')) {
        return
      }
      const interactive = target.closest('button, a, [role="button"], [role="tab"]')
      if (!interactive) return
      const range = rangeRef.current
      if (!range) return
      const container =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as Element)
          : range.commonAncestorContainer.parentElement
      if (!container) return
      if (!container.contains(interactive) && !interactive.contains(container)) return
      event.preventDefault()
      event.stopPropagation()
    }
    document.addEventListener('click', onClickCapture, true)
    return () => document.removeEventListener('click', onClickCapture, true)
  }, [])

  const handleSave = async () => {
    if (selectionMode !== 'vocab' || !medicalTerm || !isLoaded || isLoadingAI) return
    setSaveError(null)
    setAuthOverride(null)
    setIsSaving(true)
    try {
      const result = await saveMedicalTerm(medicalTerm, { scenarioId: contextRef.current?.caseId })
      if (result === 'auth') {
        setAuthOverride('Sign in to save terms to your account.')
      } else if (result === 'failed') {
        setSaveError("Couldn't save this term. Try again.")
      } else if (result === 'invalid') {
        setSaveError('A real definition is required before this term can be saved.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  if (!selectedText || !selectionPosition) return null

  const definitionText = medicalTerm ? medicalTerm.shortDefinition || medicalTerm.definition : ''
  const definitionIsPlaceholder = isPlaceholderVocabDefinition(definitionText)
  const canSave =
    selectionMode === 'vocab' &&
    Boolean(medicalTerm) &&
    !isLoadingAI &&
    !aiError &&
    !definitionIsPlaceholder &&
    sessionCanSave
  const saved = medicalTerm ? hasSavedTerm(medicalTerm) : false
  const combinedError =
    saveError ??
    aiError ??
    (selectionMode === 'vocab' && definitionIsPlaceholder && medicalTerm
      ? 'A real definition is required to save. Set OPENAI_API_KEY in .env.local (and redeploy on Vercel), or turn off DEMO_MODE.'
      : null)

  return (
    <MedicalTermPopover
      mode={selectionMode === 'simplify' ? 'simplify' : 'definition'}
      medicalTerm={medicalTerm}
      simplifyExplanation={simplifyExplanation}
      selectedText={selectedText}
      position={selectionPosition}
      onClose={handleClose}
      onSave={handleSave}
      isSaved={saved}
      isSaving={isSaving}
      canSave={canSave}
      isLoading={isLoadingAI || lookupPending}
      isAIGenerated={isAIGeneratedTerm(medicalTerm) && !fromCache}
      fromCache={fromCache}
      errorMessage={combinedError}
      authHint={
        authOverride ??
        (selectionMode === 'vocab' && !sessionCanSave && medicalTerm
          ? 'Sign in to save terms to your account.'
          : null)
      }
      placement={placement}
      dockBottom={dockBottom}
    />
  )
}
