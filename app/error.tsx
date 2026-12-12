'use client'

/** Plain `<a>` only — avoid `next/link` here so this boundary never depends on router chunks. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h2 className="medcess-display text-xl text-gray-900">Something went wrong</h2>
      <p className="text-sm text-gray-600">{error.message || 'An unexpected error occurred.'}</p>
      {error.digest ? (
        <p className="text-xs text-gray-400">Reference: {error.digest}</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-primary-600 px-5 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          Try again
        </button>
        <a href="/" className="text-sm text-primary-600 underline hover:text-primary-800">
          Home
        </a>
      </div>
    </div>
  )
}
