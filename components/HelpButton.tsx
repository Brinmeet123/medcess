'use client'

import { CircleHelp } from 'lucide-react'

type Props = {
  onClick: () => void
  label?: string
}

export default function HelpButton({ onClick, label = 'Page tips' }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-primary-200 px-3 text-sm font-semibold text-primary-800 transition-colors hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 dark:border-medcess-dark-border dark:text-primary-200 dark:hover:bg-medcess-dark-card"
      aria-label={label}
      title={label}
    >
      <CircleHelp className="size-4" aria-hidden="true" />
      Tips
    </button>
  )
}
