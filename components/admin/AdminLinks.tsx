import Link from 'next/link'

const LINKS = [
  { href: '/admin/gamification', label: 'Gamification' },
  { href: '/admin/ai-usage', label: 'AI usage' },
  { href: '/admin/vocab', label: 'Vocabulary' },
]

export default function AdminLinks({ current }: { current: string }) {
  return (
    <nav className="mb-6 flex flex-wrap gap-2" aria-label="Admin">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={`rounded-xl px-3 py-1.5 text-sm font-bold ${
            current === link.href
              ? 'bg-primary-600 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-primary-50 dark:bg-medcess-dark-muted dark:text-slate-100 dark:hover:bg-primary-900'
          }`}
          aria-current={current === link.href ? 'page' : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  )
}
