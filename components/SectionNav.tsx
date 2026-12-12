'use client'

export type ClinicalSection = 'history' | 'exam' | 'tests' | 'diagnosis' | 'debrief'

export const SECTION_ORDER: { id: ClinicalSection; label: string }[] = [
  { id: 'history', label: 'Interview' },
  { id: 'exam', label: 'Exam' },
  { id: 'tests', label: 'Tests' },
  { id: 'diagnosis', label: 'Diagnosis' },
  { id: 'debrief', label: 'Results' },
]

export const SECTION_STEP_COUNT = SECTION_ORDER.length

export function clinicalSectionToStep(section: ClinicalSection): number {
  const i = SECTION_ORDER.findIndex((s) => s.id === section)
  return i < 0 ? 1 : i + 1
}

type Props = {
  active: ClinicalSection
  /** 1 = Interview … 5 = Results. Tabs with step > maxUnlockedStep are locked (with exceptions below). */
  maxUnlockedStep: number
  onChange: (section: ClinicalSection) => void
  canAccessDiagnosis: boolean
  canAccessDebrief: boolean
}

function CheckIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M11.2 3.5L5.25 9.45L2.8 7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function tabButtonClasses(opts: {
  isActive: boolean
  isCompleted: boolean
  isLocked: boolean
}) {
  const { isActive, isCompleted, isLocked } = opts
  const base =
    'flex min-w-0 items-center justify-center border-r border-slate-200 transition-colors last:border-r-0 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 dark:border-[#14345C]'
  if (isLocked) {
    return `${base} bg-slate-50 text-slate-500 cursor-not-allowed font-medium dark:bg-[#071A33] dark:text-slate-400`
  }
  if (isActive) {
    return `${base} bg-primary-100 text-primary-900 font-bold cursor-pointer after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary-600 dark:bg-primary-800 dark:text-primary-100 dark:after:bg-primary-400`
  }
  if (isCompleted) {
    return `${base} bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold cursor-pointer hover:bg-emerald-100/90 dark:hover:bg-emerald-950/60`
  }
  return `${base} bg-slate-50 dark:bg-[#0a1f3d] text-slate-600 dark:text-[#CBD5E1] font-medium cursor-pointer hover:bg-slate-100/90 dark:hover:bg-[#14345C]/40`
}

export default function SectionNav({
  active,
  maxUnlockedStep,
  onChange,
  canAccessDiagnosis,
  canAccessDebrief,
}: Props) {
  const activeStep = clinicalSectionToStep(active)
  const clampedMax = Math.max(1, Math.min(SECTION_STEP_COUNT, maxUnlockedStep))

  const tabs = SECTION_ORDER.map((section, index) => {
      const step = index + 1
      const isActive = active === section.id
      const hardLockDiagnosis = section.id === 'diagnosis' && !canAccessDiagnosis
      const hardLockDebrief = section.id === 'debrief' && !canAccessDebrief
      const stepLock = step > clampedMax && !(section.id === 'debrief' && canAccessDebrief)
      const isLocked = hardLockDiagnosis || hardLockDebrief || stepLock
      const isCompleted = step < activeStep

      let lockTitle: string | undefined
      if (isLocked) {
        if (hardLockDiagnosis) lockTitle = 'Open the exam and order at least one test first.'
        else if (hardLockDebrief) lockTitle = 'Choose a final diagnosis to view results.'
        else lockTitle = 'Complete the previous step to unlock.'
      }

      return (
        <button
          key={section.id}
          type="button"
          onClick={() => !isLocked && onChange(section.id)}
          disabled={isLocked}
          aria-current={isActive ? 'step' : undefined}
          className={[
            'relative min-h-11 px-0.5 py-2 text-center text-[11px] leading-tight sm:min-h-12 sm:px-3 sm:text-sm',
            tabButtonClasses({ isActive, isCompleted, isLocked }),
          ].join(' ')}
          title={lockTitle}
        >
          <span className="flex w-full min-w-0 items-center justify-center gap-1.5 text-center">
            {isCompleted && <CheckIcon className="hidden shrink-0 text-emerald-600 dark:text-emerald-400 sm:block" />}
            <span>{section.label}</span>
          </span>
        </button>
      )
    })

  return (
    <div
      className="sticky top-16 z-10 mb-4 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-[#14345C] dark:bg-[#071A33] sm:mb-6"
      role="navigation"
      aria-label="Case steps"
    >
      <div className="grid w-full grid-cols-[1.2fr_.8fr_.8fr_1.2fr_1fr] sm:grid-cols-5">
        {tabs}
      </div>
    </div>
  )
}
