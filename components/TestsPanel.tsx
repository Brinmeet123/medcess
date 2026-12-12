'use client'

import { Check } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type { Scenario } from '@/data/scenarios'
import { testCatalog, type TestCategory, type TestKind } from '@/data/testCatalog'
import { groupCatalogByCategory } from '@/lib/groupCatalogByCategory'
import { resolveTest } from '@/lib/testEngine'
import CatalogBrowseLayout, { CatalogPhoneBrowse, catalogFilterControlClass } from './catalog/CatalogBrowseLayout'
import CatalogCategorySidebar from './catalog/CatalogCategorySidebar'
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
  const phoneHeadingId = useId()
  const kindId = useId()
  const [selectedCategory, setSelectedCategory] = useState<TestCategory | 'All'>('All')
  const [selectedKind, setSelectedKind] = useState<TestKind | 'All'>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [commonOnly, setCommonOnly] = useState(false)
  const [orderedTests, setOrderedTests] = useState(() => initialOrderedTests ?? new Map<string, OrderedTest>())

  useEffect(() => {
    if (initialOrderedTests) setOrderedTests(initialOrderedTests)
  }, [initialOrderedTests])

  const testsVocabText = useMemo(() => {
    const lines: string[] = []
    orderedTests.forEach((ordered) => lines.push(ordered.result))
    return lines.join('\n')
  }, [orderedTests])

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

  const desktopList = groupedTests.map((group) => (
    <div key={group.category || 'all'}>
      {group.category ? <CatalogSectionHeader title={group.category} /> : null}
      <div className="space-y-3">
        {group.items.map((test) => {
          const isOrdered = orderedTests.has(test.id)
          return (
            <div
              key={test.id}
              className={`rounded-lg border-2 p-4 transition-colors ${
                isOrdered
                  ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                  : 'border-gray-200 bg-white hover:border-primary-200 dark:border-[#14345C] dark:bg-[#0a1f3d] dark:hover:border-primary-600'
              }`}
            >
              <div className="mb-2 flex items-start justify-between">
                <div className="flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-gray-900 dark:text-[#F8FAFC]">{test.name}</h3>
                    <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-[#14345C] dark:text-[#CBD5E1]">
                      {test.kind}
                    </span>
                    {test.common && (
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                        Common
                      </span>
                    )}
                    {isOrdered && (
                      <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700 dark:bg-green-950/50 dark:text-green-300">
                        Ordered
                      </span>
                    )}
                  </div>
                  <p className="mb-1 text-sm text-gray-600 dark:text-[#CBD5E1]">
                    <VocabText text={test.description} onTermClick={onTermClick} onTermSave={onTermSave} />
                  </p>
                  {test.typicalUses.length > 0 && (
                    <p className="text-xs text-gray-500 dark:text-[#94a3b8]">
                      Typical uses: {test.typicalUses.join(', ')}
                    </p>
                  )}
                </div>
                {!isOrdered && (
                  <button
                    type="button"
                    onClick={() => handleOrderTest(test.id)}
                    className="ml-4 whitespace-nowrap rounded-md bg-primary-600 px-4 py-2 text-sm text-white transition hover:bg-primary-700"
                  >
                    Order
                  </button>
                )}
              </div>
              {isOrdered && (
                <div
                  className="vocab-simplify-block mt-3 border-t border-gray-200 pt-3 dark:border-[#14345C]"
                  data-vocab-mode="simplify"
                >
                  <p className="mb-1 text-sm font-medium text-gray-900 dark:text-[#F8FAFC]">Result:</p>
                  <p className="rounded border border-gray-200 bg-white p-2 text-sm text-gray-700 dark:border-[#14345C] dark:bg-[#020817] dark:text-[#CBD5E1]">
                    {orderedTests.get(test.id)?.result || ''}
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  ))

  const phoneList = groupedTests.map((group) => (
    <div key={group.category || 'all'}>
      {group.category && <CatalogSectionHeader title={group.category} />}
      <ul className="divide-y divide-slate-200 dark:divide-medcess-dark-border">
        {group.items.map((test) => {
          const orderedTest = orderedTests.get(test.id)
          return (
            <li key={test.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="break-words text-sm font-semibold text-slate-950 dark:text-slate-100">{test.name}</h4>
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
    <>
      <section aria-labelledby={phoneHeadingId} className="case-panel !mb-0 !p-4 min-[1100px]:hidden">
        <h2 id={phoneHeadingId} className="medcess-display mb-3 text-xl text-slate-950 dark:text-slate-100">Diagnostic Tests</h2>
        <VocabContextBlock source="tests" scenarioId={scenario.id} text={testsVocabText}>
          <CatalogPhoneBrowse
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
            list={phoneList}
          />
        </VocabContextBlock>
      </section>

      <div className="case-panel hidden min-[1100px]:block">
        <h2 id={headingId} className="mb-4 text-lg font-semibold text-gray-900 dark:text-[#F8FAFC]">Diagnostic Tests</h2>
        <VocabContextBlock source="tests" scenarioId={scenario.id} text={testsVocabText}>
          <CatalogBrowseLayout
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search tests..."
            emptyMessage="No tests found"
            isEmpty={filteredTests.length === 0}
            sidebar={
              <CatalogCategorySidebar
                categories={CATEGORIES}
                selected={selectedCategory}
                onSelect={setSelectedCategory}
                footer={
                  <>
                    <div className="mb-4">
                      <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-[#CBD5E1]">Kind</label>
                      <div className="space-y-1">
                        {(['All', ...KINDS] as const).map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => setSelectedKind(kind)}
                            className={`w-full rounded px-3 py-2 text-left text-sm ${
                              selectedKind === kind
                                ? 'bg-primary-100 font-medium text-primary-800 dark:bg-primary-900/50 dark:text-primary-300'
                                : 'text-gray-700 hover:bg-gray-50 dark:text-[#CBD5E1] dark:hover:bg-[#14345C]/40'
                            }`}
                          >
                            {kind}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={commonOnly}
                        onChange={(event) => setCommonOnly(event.target.checked)}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700 dark:text-[#CBD5E1]">Common only</span>
                    </label>
                  </>
                }
              />
            }
            list={desktopList}
          />
        </VocabContextBlock>
      </div>
    </>
  )
}
