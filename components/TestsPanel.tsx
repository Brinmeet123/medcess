'use client'

import { Check } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type { Scenario } from '@/data/scenarios'
import { testCatalog, type TestCategory, type TestKind } from '@/data/testCatalog'
import { groupCatalogByCategory } from '@/lib/groupCatalogByCategory'
import { resolveTest } from '@/lib/testEngine'
import CatalogBrowseLayout, { catalogFilterControlClass } from './catalog/CatalogBrowseLayout'
import CatalogSectionHeader from './catalog/CatalogSectionHeader'
import VocabContextBlock from './VocabContextBlock'
import VocabText from './VocabText'

type Props = {
  scenario: Scenario
  orderedTests?: Map<string, OrderedTest>
  onTestsOrdered: (tests: Map<string, OrderedTest>) => void
  onTermClick?: (term: string) => void
  onTermSave?: (term: string) => void
}

type OrderedTest = {
  testId: string
  result: string
}

const CATEGORIES: readonly TestCategory[] = [
  'Cardiac', 'Pulmonary', 'Neurology', 'GI', 'Renal',
  'Endocrine', 'Infectious', 'Hematology', 'MSK', 'Imaging', 'Other',
]
const KINDS: readonly TestKind[] = ['Lab', 'Imaging', 'Bedside', 'Procedure']

export default function TestsPanel({
  scenario,
  orderedTests: initialOrderedTests,
  onTestsOrdered,
  onTermClick,
  onTermSave,
}: Props) {
  const headingId = useId()
  const kindId = useId()
  const [selectedCategory, setSelectedCategory] = useState<TestCategory | 'All'>('All')
  const [selectedKind, setSelectedKind] = useState<TestKind | 'All'>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [commonOnly, setCommonOnly] = useState(false)
  const [orderedTests, setOrderedTests] = useState(() => initialOrderedTests ?? new Map<string, OrderedTest>())

  useEffect(() => {
    if (initialOrderedTests) setOrderedTests(initialOrderedTests)
  }, [initialOrderedTests])

  const filteredTests = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return testCatalog.filter((test) => {
      const categoryMatch = selectedCategory === 'All' || test.category === selectedCategory
      const kindMatch = selectedKind === 'All' || test.kind === selectedKind
      const searchMatch =
        query === '' ||
        test.name.toLowerCase().includes(query) ||
        test.description.toLowerCase().includes(query) ||
        test.typicalUses.some((use) => use.toLowerCase().includes(query))

      return categoryMatch && kindMatch && searchMatch && (!commonOnly || test.common)
    })
  }, [selectedCategory, selectedKind, searchQuery, commonOnly])

  const groupedTests = useMemo(
    () => groupCatalogByCategory(filteredTests, CATEGORIES, selectedCategory === 'All'),
    [filteredTests, selectedCategory]
  )

  const handleOrderTest = (testId: string) => {
    if (orderedTests.has(testId)) return

    const nextOrdered = new Map(orderedTests)
    nextOrdered.set(testId, { testId, result: resolveTest(scenario, testId).result })
    setOrderedTests(nextOrdered)
    onTestsOrdered(nextOrdered)
  }

  const list = groupedTests.map((group) => (
    <div key={group.category || 'all'}>
      {group.category && <CatalogSectionHeader title={group.category} />}
      <ul className="divide-y divide-slate-200 dark:divide-medcess-dark-border">
        {group.items.map((test) => {
          const orderedTest = orderedTests.get(test.id)

          return (
            <li key={test.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="break-words text-sm font-semibold text-slate-950 dark:text-slate-100 sm:text-base">{test.name}</h4>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {test.kind}{test.common && ' · Common'}
                  </p>
                </div>

                {orderedTest ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <Check size={14} aria-hidden="true" /> Ordered
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Order ${test.name}`}
                    onClick={() => handleOrderTest(test.id)}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-primary-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                  >
                    Order
                  </button>
                )}
              </div>

              <p className="mt-1 break-words text-sm text-slate-700 dark:text-slate-200">
                <VocabText text={test.description} onTermClick={onTermClick} onTermSave={onTermSave} />
              </p>
              {test.typicalUses.length > 0 && (
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Typical uses: {test.typicalUses.join(', ')}
                </p>
              )}

              {orderedTest && (
                <VocabContextBlock
                  source="tests"
                  scenarioId={scenario.id}
                  text={orderedTest.result}
                  mode="simplify"
                  className="mt-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 dark:border-medcess-dark-border dark:bg-medcess-dark-bg"
                >
                  <p className="text-xs font-semibold text-primary-900 dark:text-primary-200">Result</p>
                  <p className="mt-0.5 break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {orderedTest.result}
                  </p>
                </VocabContextBlock>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  ))

  return (
    <section aria-labelledby={headingId} className="case-panel !mb-0 !p-4 sm:!p-5">
      <h2 id={headingId} className="medcess-display mb-3 text-xl text-slate-950 dark:text-slate-100">Diagnostic Tests</h2>
      <VocabContextBlock source="tests" scenarioId={scenario.id}>
        <CatalogBrowseLayout
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search tests..."
          categories={CATEGORIES}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          commonOnly={commonOnly}
          onCommonChange={setCommonOnly}
          extraFilters={
            <div className="min-w-0">
              <label htmlFor={kindId} className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Kind</label>
              <select
                id={kindId}
                value={selectedKind}
                onChange={(event) => setSelectedKind(event.target.value as TestKind | 'All')}
                className={catalogFilterControlClass}
              >
                <option value="All">All</option>
                {KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
              </select>
            </div>
          }
          emptyMessage="No tests match these filters."
          isEmpty={filteredTests.length === 0}
          list={list}
        />
      </VocabContextBlock>
    </section>
  )
}
