export default function CommunityNotice({ error, saved }: { error?: string; saved?: string }) {
  if (error) return <p className="mt-3 text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
  if (saved) return <p className="mt-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">{saved}</p>
  return null
}
