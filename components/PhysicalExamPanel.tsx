'use client'

import { useState, useEffect } from 'react'
import { PhysicalExamSection } from '@/data/scenarios'
import VocabText from './VocabText'
import VocabContextBlock from './VocabContextBlock'

type Props = {
  sections: PhysicalExamSection[]
  /** Psychiatry and mood cases: structured MSE sections shown below physical exam. */
  mentalStatusExam?: PhysicalExamSection[]
  scenarioId?: string
  viewedSections?: string[]
  onSectionsViewed: (sectionIds: string[]) => void
  onTermClick?: (term: string) => void
  onTermSave?: (term: string) => void
}

export default function PhysicalExamPanel({ sections, mentalStatusExam = [], scenarioId, viewedSections: initialViewedSections = [], onSectionsViewed, onTermClick, onTermSave }: Props) {
  const [viewedSections, setViewedSections] = useState<Set<string>>(new Set(initialViewedSections))
  const [expandedSection, setExpandedSection] = useState<string | null>(null)

  // Sync with parent when initial viewed sections change
  useEffect(() => {
    setViewedSections(new Set(initialViewedSections))
  }, [initialViewedSections])

  const handleSectionClick = (sectionId: string) => {
    const newViewed = new Set(viewedSections)
    newViewed.add(sectionId)
    setViewedSections(newViewed)
    setExpandedSection(expandedSection === sectionId ? null : sectionId)
    onSectionsViewed(Array.from(newViewed))
  }

  const examContextText = [...sections, ...mentalStatusExam]
    .map((s) => `${s.summary}\n${s.details}`)
    .join('\n')

  const renderGrid = (blockSections: PhysicalExamSection[]) => {
    const selected = blockSections.find((section) => section.id === expandedSection)
    const findingsId = selected ? `exam-findings-${selected.id}` : undefined

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {blockSections.map((section) => {
            const isViewed = viewedSections.has(section.id)
            const isExpanded = selected?.id === section.id
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => handleSectionClick(section.id)}
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? findingsId : undefined}
                className={`min-h-12 w-full rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:px-3 ${
                  isExpanded
                    ? 'border-primary-300 bg-primary-50 text-primary-900 dark:border-primary-500/50 dark:bg-primary-900/40 dark:text-primary-100'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-primary-200 dark:border-[#14345C] dark:bg-[#0a1f3d] dark:text-slate-200 dark:hover:border-primary-500/40'
                }`}
              >
                <span className="block break-words text-sm font-semibold">{section.label}</span>
                {isViewed && (
                  <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">Opened</span>
                )}
              </button>
            )
          })}
        </div>
        {selected && (
          <section id={findingsId} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#14345C] dark:bg-[#020817] sm:p-4">
            <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{selected.label} findings</h3>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              <VocabText text={selected.summary} onTermClick={onTermClick} onTermSave={onTermSave} />
            </p>
            {selected.details && (
              <p className="mt-2 border-t border-slate-200 pt-2 text-sm leading-relaxed text-slate-700 dark:border-[#14345C] dark:text-slate-300">
                <VocabText text={selected.details} onTermClick={onTermClick} onTermSave={onTermSave} />
              </p>
            )}
          </section>
        )}
      </div>
    )
  }

  return (
    <div className="case-panel !p-3.5 sm:!p-6">
      <VocabContextBlock source="exam" scenarioId={scenarioId} text={examContextText}>
        <h2 className="mb-3 text-lg font-semibold text-slate-900 dark:text-slate-100">Physical Examination</h2>
        {renderGrid(sections)}
        {mentalStatusExam.length > 0 && (
          <>
            <h2 className="mb-3 mt-6 text-lg font-semibold text-slate-900 dark:text-slate-100">Mental Status Examination</h2>
            {renderGrid(mentalStatusExam)}
          </>
        )}
      </VocabContextBlock>
    </div>
  )
}

