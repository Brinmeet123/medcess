'use client'

/** In-case flow: Interview → Exam → Tests → Diagnosis → Result */
export type SimulatorStep = 1 | 2 | 3 | 4 | 5

const STEPS: { step: SimulatorStep; label: string }[] = [
  { step: 1, label: 'Interview' },
  { step: 2, label: 'Exam' },
  { step: 3, label: 'Tests' },
  { step: 4, label: 'Diagnosis' },
  { step: 5, label: 'Result' },
]

type Props = {
  currentStep: SimulatorStep
  className?: string
}

export default function SimulatorProgressBar({ currentStep, className = '' }: Props) {
  return (
    <nav className={`w-full ${className}`} aria-label="Case progress">
      <ol className="flex flex-wrap items-center justify-center gap-2">
        {STEPS.map(({ step, label }) => {
          const isCurrent = step === currentStep
          const isPast = step < currentStep
          return (
            <li key={step} className="flex items-center gap-2">
              <span
                className={[
                  'flex h-9 min-w-9 items-center justify-center rounded-xl border-2 px-2 text-sm font-black tabular-nums',
                  isCurrent
                    ? 'border-primary-600 bg-primary-600 text-white ring-2 ring-primary-300/50 dark:ring-primary-400/35'
                    : isPast
                      ? 'border-primary-200 bg-primary-100 text-primary-900 dark:border-primary-400/40 dark:bg-primary-800/60 dark:text-primary-100'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-medcess-dark-border dark:bg-medcess-dark-bg dark:text-slate-300',
                ].join(' ')}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span className="sr-only">{isCurrent ? `Current step, ${label}` : isPast ? `Finished, ${label}` : label}</span>
                <span aria-hidden="true">{step}</span>
              </span>
              <span
                className={[
                  'text-xs font-bold sm:text-sm',
                  isCurrent
                    ? 'text-primary-900 dark:text-primary-100'
                    : isPast
                      ? 'text-primary-800 dark:text-primary-200'
                      : 'text-slate-500 dark:text-slate-400',
                ].join(' ')}
              >
                {label}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
