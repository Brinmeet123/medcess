'use client'

import { Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

type Suggestion = { id: string; name: string }
type SearchResult = { query: string; options: Suggestion[] }

type Props = {
  disabled?: boolean
  formId?: string
  onSubmit: (value: { raw: string; diagnosisId?: string }) => void
}

export default function DiagnosisGuessInput({ disabled, formId, onSubmit }: Props) {
  const listId = useId()
  const inputId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [value, setValue] = useState('')
  const [selection, setSelection] = useState<Suggestion | null>(null)
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState<SearchResult | null>(null)
  const [active, setActive] = useState(-1)
  const query = value.trim()
  const options = result?.query === query ? result.options : []
  const showSuggestions = open && !disabled && !selection && options.length > 0

  useEffect(() => {
    if (!query || selection || disabled) return

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/daily-case/suggest?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        })
        if (!response.ok) return
        const payload = (await response.json()) as { suggestions: Suggestion[] }
        if (!controller.signal.aborted && Array.isArray(payload.suggestions)) {
          setResult({ query, options: payload.suggestions })
        }
      } catch {
        // The guess can still be submitted if the suggestion request fails.
      }
    }, 90)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, selection, disabled])

  useEffect(() => {
    if (!showSuggestions) return
    function closeFromOutside(event: PointerEvent) {
      if (event.target instanceof Node && !formRef.current?.contains(event.target)) {
        setOpen(false)
        setActive(-1)
      }
    }
    document.addEventListener('pointerdown', closeFromOutside)
    return () => document.removeEventListener('pointerdown', closeFromOutside)
  }, [showSuggestions])

  function choose(option: Suggestion) {
    setValue(option.name)
    setSelection(option)
    setOpen(false)
    setActive(-1)
  }

  return (
    <form
      id={formId}
      ref={formRef}
      className="relative"
      data-daily-guess
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false)
          setActive(-1)
        }
      }}
      onSubmit={(event) => {
        event.preventDefault()
        if (!query || disabled) return
        setOpen(false)
        setActive(-1)
        onSubmit(selection ? { raw: selection.name, diagnosisId: selection.id } : { raw: query })
      }}
    >
      <label htmlFor={inputId} className="mb-2 block text-sm font-bold text-slate-900 dark:text-primary-100">
        What’s your diagnosis?
      </label>
      <div className="flex items-stretch gap-2">
        <div className="relative flex min-w-0 flex-1">
          <Search className="pointer-events-none absolute inset-y-0 left-3 my-auto size-5 text-primary-700 dark:text-primary-300" aria-hidden="true" />
          <input
            id={inputId}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showSuggestions}
            aria-controls={showSuggestions ? listId : undefined}
            aria-activedescendant={showSuggestions && options[active] ? `${listId}-${options[active].id}` : undefined}
            value={value}
            disabled={disabled}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            placeholder="Type a diagnosis"
            className="min-h-[48px] w-full min-w-0 rounded-xl border-2 border-primary-300 bg-white py-2.5 pl-10 pr-3 text-base text-slate-950 outline-none placeholder:text-slate-500 focus:border-primary-600 focus:ring-2 focus:ring-primary-200 disabled:opacity-60 dark:border-primary-400/40 dark:bg-medcess-dark-muted dark:text-primary-50 dark:placeholder:text-slate-400 dark:focus:border-primary-400 dark:focus:ring-primary-500/30"
            onChange={(event) => {
              setValue(event.target.value)
              setSelection(null)
              setActive(-1)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !selection && options.length > 0) {
                event.preventDefault()
                setOpen(true)
                setActive((index) => {
                  if (index < 0) return event.key === 'ArrowDown' ? 0 : options.length - 1
                  const offset = event.key === 'ArrowDown' ? 1 : -1
                  return (index + offset + options.length) % options.length
                })
                return
              }
              if (event.key === 'Escape') {
                setOpen(false)
                setActive(-1)
                return
              }
              if (event.key === 'Enter' && showSuggestions && options[active]) {
                event.preventDefault()
                choose(options[active])
              }
            }}
          />
        </div>
        <button
          type="submit"
          disabled={disabled || !query}
          className="min-h-[48px] shrink-0 rounded-xl border-b-4 border-primary-900 bg-primary-600 px-4 text-sm font-bold text-white hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 active:translate-y-0.5 disabled:translate-y-0 disabled:opacity-55 sm:px-6 dark:border-primary-900 dark:focus-visible:outline-primary-300"
        >
          {disabled ? 'Checking…' : 'Submit'}
        </button>
      </div>

      {showSuggestions && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching diagnoses"
          className="relative z-20 mt-1 max-h-56 w-full overflow-y-auto overscroll-contain rounded-xl border border-primary-200 bg-white p-1.5 shadow-xl shadow-primary-900/10 sm:absolute dark:border-primary-400/40 dark:bg-medcess-dark-card"
        >
          {options.map((option, index) => (
            <li
              key={option.id}
              id={`${listId}-${option.id}`}
              role="option"
              aria-selected={index === active}
              className={`flex min-h-[44px] cursor-pointer items-center rounded-lg px-3 py-2.5 text-sm font-semibold sm:text-base ${
                index === active
                  ? 'bg-primary-100 text-primary-900 dark:bg-primary-800/55 dark:text-white'
                  : 'text-slate-800 hover:bg-primary-50 dark:text-slate-100 dark:hover:bg-primary-900'
              }`}
              ref={(row) => {
                if (row && index === active && row.parentElement) {
                  const list = row.parentElement.getBoundingClientRect()
                  const item = row.getBoundingClientRect()
                  if (item.top < list.top || item.bottom > list.bottom) {
                    row.parentElement.scrollTop += item.top < list.top ? item.top - list.top : item.bottom - list.bottom
                  }
                }
              }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
            >
              {option.name}
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
