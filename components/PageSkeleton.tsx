export default function PageSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6" aria-busy="true" aria-live="polite">
      <p className="sr-only">{label}</p>
      <div className="h-3 w-24 animate-pulse rounded bg-slate-200 motion-reduce:animate-none dark:bg-medcess-dark-muted" />
      <div className="mt-3 h-9 w-56 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none dark:bg-medcess-dark-muted" />
      <div className="mt-6 h-28 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none dark:bg-medcess-dark-muted" />
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none dark:bg-medcess-dark-muted" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200 motion-reduce:animate-none dark:bg-medcess-dark-muted" />
      </div>
    </div>
  )
}
