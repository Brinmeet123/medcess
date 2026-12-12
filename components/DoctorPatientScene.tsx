'use client'

import { ArrowRight, Stethoscope, UserRound } from 'lucide-react'

type Props = {
  patientName: string
  onPatientClick?: () => void
}

export default function DoctorPatientScene({ patientName, onPatientClick }: Props) {
  return (
    <section aria-label="Scene" className="case-panel !mb-4 !p-3 sm:!p-4">
      <div className="mx-auto grid max-w-md grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-5">
        <div className="flex min-w-0 items-center gap-2 sm:justify-end">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-100 text-primary-700 dark:bg-primary-900/60 dark:text-primary-200 sm:size-10">
            <Stethoscope className="size-4 sm:size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">You</div>
            <div className="text-xs text-slate-600 dark:text-slate-400">Doctor</div>
          </div>
        </div>
        <ArrowRight className="size-4 text-slate-400" aria-hidden />
        <button
          type="button"
          onClick={onPatientClick}
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-1 py-1 text-left transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:hover:bg-primary-900/40 sm:px-2"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-100 text-primary-700 dark:bg-primary-900/60 dark:text-primary-200 sm:size-10">
            <UserRound className="size-4 sm:size-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{patientName}</span>
            <span className="block text-xs text-slate-600 dark:text-slate-400">Patient</span>
          </span>
        </button>
      </div>
    </section>
  )
}
