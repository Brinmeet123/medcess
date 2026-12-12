'use client'

import { useState, useEffect, useRef } from 'react'
import type { MedicalTerm } from '@/src/types/medicalTerm'

type PopoverMode = 'definition' | 'simplify'

type Props = {
  mode?: PopoverMode
  medicalTerm: MedicalTerm | null
  simplifyExplanation?: string | null
  selectedText: string
  position: { x: number; y: number } | null
  onClose: () => void
  onSave: () => void
  isSaved: boolean
  isSaving: boolean
  canSave: boolean
  isLoading?: boolean
  isAIGenerated?: boolean
  fromCache?: boolean
  errorMessage?: string | null
  /** Shown when save is disabled because the user is not signed in */
  authHint?: string | null
  placement?: 'anchor' | 'dock'
  dockBottom?: number
}

export default function MedicalTermPopover({
  mode = 'definition',
  medicalTerm,
  simplifyExplanation = null,
  selectedText,
  position,
  onClose,
  onSave,
  isSaved,
  isSaving,
  canSave,
  isLoading = false,
  isAIGenerated = false,
  fromCache = false,
  errorMessage = null,
  authHint = null,
  placement = 'anchor',
  dockBottom = 0,
}: Props) {
  const popoverRef = useRef<HTMLDivElement>(null)
  const [moreDetails, setMoreDetails] = useState(false)
  const isSimplify = mode === 'simplify'

  useEffect(() => {
    setMoreDetails(false)
  }, [medicalTerm?.id, selectedText, mode])

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [onClose])

  useEffect(() => {
    if (placement === 'dock') return
    const openedAt = Date.now()
    const handleClickOutside = (e: MouseEvent) => {
      if (Date.now() - openedAt < 500) return
      const target = e.target
      if (target instanceof Element && target.closest('input, textarea, select, [data-daily-guess], [data-vocab-lookup]')) {
        return
      }
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const t = setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 80)
    return () => {
      clearTimeout(t)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [onClose, placement])

  if (!position) return null

  const heading = medicalTerm?.term ?? selectedText
  const shortDef = isSimplify
    ? simplifyExplanation
    : medicalTerm
      ? medicalTerm.shortDefinition
      : null
  const longDef = medicalTerm?.definition

  const getPosition = () => {
    const padding = 10
    let x = position.x
    let y = position.y - 10
    if (typeof window !== 'undefined') {
      const maxWidth = 340
      const maxHeight = 420
      if (x + maxWidth / 2 > window.innerWidth - padding) {
        x = window.innerWidth - maxWidth / 2 - padding
      }
      if (x - maxWidth / 2 < padding) {
        x = maxWidth / 2 + padding
      }
      if (y - maxHeight < padding) {
        y = position.y + 28
      }
    }
    return { x, y }
  }

  const pos = getPosition()

  const docked = placement === 'dock'

  return (
    <div
      ref={popoverRef}
      data-vocab-popover
      role="dialog"
      aria-label={isSimplify ? 'Simpler explanation' : 'Definition'}
      className={
        docked
          ? 'fixed z-[70] inset-x-0 mx-auto w-full max-w-lg px-3'
          : 'fixed z-[60] bg-white dark:bg-[#071A33] rounded-2xl shadow-xl border-2 border-primary-200 dark:border-primary-400/40 p-3 max-w-sm w-[min(100vw-24px,340px)]'
      }
      style={
        docked
          ? { bottom: dockBottom }
          : {
              left: `${pos.x}px`,
              top: `${pos.y}px`,
              transform: 'translate(-50%, -100%)',
            }
      }
      onMouseDown={(event) => {
        const target = event.target
        if (target instanceof Element && target.closest('button, a, input, textarea')) return
        event.preventDefault()
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className={
          docked
            ? 'rounded-t-2xl border-2 border-primary-200 bg-white p-3 shadow-xl dark:border-[#14345C] dark:bg-[#071A33] max-h-[40vh] overflow-y-auto'
            : ''
        }
        style={
          docked
            ? { paddingBottom: dockBottom > 0 ? 12 : 'max(12px, env(safe-area-inset-bottom))' }
            : undefined
        }
      >
      <p className="text-[11px] uppercase tracking-wide text-primary-600 dark:text-primary-300 mb-1">
        {isSimplify ? 'SIMPLER EXPLANATION' : 'DEFINITION'}
      </p>

      <div className="flex justify-between items-start gap-2 mb-2">
        <div className="min-w-0">
          <h4 className="font-bold text-base text-primary-900 dark:text-[#F8FAFC] leading-snug break-words">{heading}</h4>
          {medicalTerm && !isSimplify && (
            <p className="text-[11px] uppercase tracking-wide text-primary-600 dark:text-primary-300 mt-0.5">{medicalTerm.category}</p>
          )}
          {!isSimplify && fromCache && !isLoading && (
            <p className="text-[11px] text-emerald-800/90 mt-1">Saved definition (shared cache)</p>
          )}
          {!isSimplify && isAIGenerated && !isLoading && !fromCache && (
            <p className="text-[11px] italic text-slate-600 dark:text-slate-300 mt-1">AI-generated definition</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-gray-400 dark:text-[#94a3b8] hover:text-gray-600 dark:hover:text-[#CBD5E1] text-xl leading-none shrink-0"
          aria-label="Close"
        >
          ×
        </button>
      </div>

      {errorMessage && (
        <p className="text-sm text-red-700 dark:text-red-300 mb-3" role="alert">
          {errorMessage}
        </p>
      )}

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-[#CBD5E1] mb-3 py-2">
          <span
            className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary-500 border-t-transparent"
            aria-hidden
          />
          {isSimplify ? 'Simplifying…' : 'Looking up definition…'}
        </div>
      )}

      {!isLoading && !shortDef && !errorMessage && (
        <p className="text-sm text-gray-600 dark:text-[#CBD5E1] mb-3">
          {isSimplify ? 'No explanation available for this selection.' : 'No definition available for this selection.'}
        </p>
      )}

      {shortDef && !isLoading && (
        <div className="mb-2 space-y-2">
          <p className="text-sm text-gray-900 dark:text-[#F8FAFC]">{shortDef}</p>
          {!isSimplify && longDef && longDef !== shortDef && (
            <div>
              <button
                type="button"
                onClick={() => setMoreDetails(!moreDetails)}
                className="text-xs font-medium text-primary-700 dark:text-primary-300 hover:text-primary-900 dark:hover:text-primary-200"
              >
                {moreDetails ? '▼ Hide details' : '▶ More details'}
              </button>
              {moreDetails && (
                <p className="text-xs text-gray-700 dark:text-[#CBD5E1] mt-1 leading-relaxed border-t border-gray-100 dark:border-[#14345C] pt-2">{longDef}</p>
              )}
            </div>
          )}
          {!isSimplify && medicalTerm && medicalTerm.relatedTerms.length > 0 && (
            <p className="text-xs text-gray-600 dark:text-[#CBD5E1]">
              <span className="font-medium text-gray-700 dark:text-[#F8FAFC]">Related: </span>
              {medicalTerm.relatedTerms.join(', ')}
            </p>
          )}
          {!isSimplify && medicalTerm && medicalTerm.synonyms.length > 0 && (
            <p className="text-xs text-gray-500 dark:text-[#94a3b8]">
              <span className="font-medium text-gray-600 dark:text-[#CBD5E1]">Also called: </span>
              {medicalTerm.synonyms.join(', ')}
            </p>
          )}
        </div>
      )}

      {!isSimplify && authHint && !isSaved && (
        <p className="text-xs text-primary-900 bg-primary-50 border border-primary-200 dark:text-primary-100 dark:bg-primary-900/40 dark:border-primary-400/30 rounded px-2 py-1.5 mb-2">
          {authHint}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        {!isSimplify && (
          <button
            type="button"
            onClick={onSave}
            disabled={!canSave || isSaving || isSaved || isLoading}
            className={`flex-1 px-3 py-2 rounded transition text-sm font-medium flex items-center justify-center gap-1 ${
              isSaved
                ? 'bg-green-600 text-white cursor-default'
                : !canSave || isSaving || isLoading
                  ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                  : 'bg-primary-600 text-white hover:bg-primary-700'
            }`}
          >
            {isSaving ? 'Saving…' : isSaved ? 'Saved' : 'Save term'}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className={`px-3 py-2 bg-gray-100 dark:bg-[#14345C] text-gray-700 dark:text-[#CBD5E1] rounded hover:bg-gray-200 dark:hover:bg-[#1e4a7a] transition text-sm ${isSimplify ? 'flex-1' : ''}`}
        >
          Close
        </button>
      </div>
      </div>
    </div>
  )
}
