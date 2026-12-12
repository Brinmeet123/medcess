'use client'

import { Search } from 'lucide-react'
import { useId, type ReactNode } from 'react'

type DesktopProps = {
  sidebar: ReactNode
  searchQuery: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
  list: ReactNode
  emptyMessage: string
  isEmpty: boolean
}

/**
 * Desktop Tests / Diagnosis browse shell: sidebar filters, search, scrollable list.
 */
export default function CatalogBrowseLayout({
  sidebar,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  list,
  emptyMessage,
  isEmpty,
}: DesktopProps) {
  return (
    <div className="flex min-h-0 flex-col gap-4 lg:flex-row">
      <div className="flex-shrink-0 lg:w-48">{sidebar}</div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="mb-4 flex-shrink-0">
          <input
            type="text"
            placeholder={searchPlaceholder}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-md border border-gray-300 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-[#14345C] dark:bg-[#020817] dark:text-[#F8FAFC]"
          />
        </div>

        <div
          className="catalog-browse-scroll -mr-1 max-h-[min(600px,60vh)] min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain scroll-smooth pr-1"
          role="list"
        >
          {isEmpty ? (
            <div className="py-8 text-center text-gray-500 dark:text-[#94a3b8]">{emptyMessage}</div>
          ) : (
            list
          )}
        </div>
      </div>
    </div>
  )
}

export const catalogFilterControlClass =
  'block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-base text-slate-950 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-medcess-dark-border dark:bg-medcess-dark-bg dark:text-slate-100'

type PhoneProps<T extends string> = {
  categories: readonly T[]
  selectedCategory: T | 'All'
  onCategoryChange: (category: T | 'All') => void
  commonOnly: boolean
  onCommonChange: (checked: boolean) => void
  extraFilters?: ReactNode
  searchQuery: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
  list: ReactNode
  emptyMessage: string
  isEmpty: boolean
}

/** Phone Tests / Diagnosis browse shell: search, dropdowns, and a compact list. */
export function CatalogPhoneBrowse<T extends string>({
  categories,
  selectedCategory,
  onCategoryChange,
  commonOnly,
  onCommonChange,
  extraFilters,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  list,
  emptyMessage,
  isEmpty,
}: PhoneProps<T>) {
  const categoryId = useId()

  return (
    <div className="min-w-0">
      <div className="space-y-3 border-b border-slate-200 pb-4 dark:border-medcess-dark-border">
        <div className="relative">
          <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <input
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            className={`${catalogFilterControlClass} !pl-9`}
          />
        </div>

        <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className={extraFilters ? 'grid min-w-0 grid-cols-2 gap-3' : 'min-w-0'}>
            <div className="min-w-0">
              <label htmlFor={categoryId} className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">Category</label>
              <select
                id={categoryId}
                value={selectedCategory}
                onChange={(event) => onCategoryChange(event.target.value as T | 'All')}
                className={catalogFilterControlClass}
              >
                <option value="All">All</option>
                {categories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </div>
            {extraFilters}
          </div>

          <label className="flex min-h-11 w-fit cursor-pointer select-none items-center gap-2 rounded-md text-sm font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={commonOnly}
              onChange={(event) => onCommonChange(event.target.checked)}
              className="size-4 shrink-0 accent-primary-600"
            />
            Common only
          </label>
        </div>
      </div>

      {isEmpty ? (
        <p role="status" className="py-6 text-center text-sm text-slate-600 dark:text-slate-400">
          {emptyMessage}
        </p>
      ) : (
        <div className="space-y-5 pt-4">{list}</div>
      )}
    </div>
  )
}
