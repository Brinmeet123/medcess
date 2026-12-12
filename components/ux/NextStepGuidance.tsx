type Props = {
  children: React.ReactNode
  className?: string
  /** Visually de-emphasize when used inline in a dense layout */
  compact?: boolean
  /** When false, only the hint text is shown (e.g. next to a "Next step" button). */
  showHeading?: boolean
  /** Primary action (e.g. "Next step") rendered inside the same card below the hint */
  action?: React.ReactNode
  /** Center hint text and align the action block as one unit */
  centered?: boolean
}

export default function NextStepGuidance({
  children,
  className = '',
  compact,
  showHeading = true,
  action,
  centered = false,
}: Props) {
  return (
    <div
      className={[
        'rounded-xl border shadow-sm',
        'border-primary-200 bg-primary-50 text-medcess-navy',
        'dark:border-medcess-dark-border dark:bg-medcess-dark-card dark:text-slate-200',
        compact ? 'px-4 py-3 text-sm' : 'px-4 py-3 text-sm',
        centered ? 'text-center' : '',
        action ? 'w-full' : '',
        className,
      ].join(' ')}
      role="note"
    >
      {showHeading && (
        <p
          className={[
            'font-medium text-primary-800 dark:text-primary-300',
            centered && 'text-center',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <span className="mr-1.5" aria-hidden>
            👉
          </span>
          Next step
        </p>
      )}
      <p
        className={[
          showHeading ? 'mt-1' : '',
          'text-slate-700 dark:text-slate-200 leading-snug',
          centered ? 'text-center' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </p>
      {action != null && (
        <div className="mt-4 border-t border-primary-200 dark:border-medcess-dark-border pt-4">{action}</div>
      )}
    </div>
  )
}
