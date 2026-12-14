'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import AIUsageHeaderIndicator from '@/components/AIUsageHeaderIndicator'
import MedcessLogo from '@/components/MedcessLogo'
import NavbarXpChip from '@/components/NavbarXpChip'
import SettingsMenu from '@/components/SettingsMenu'

const navLinks = [
  { href: '/scenarios', label: 'Cases' },
  { href: '/vocab', label: 'Vocab' },
  { href: '/achievements', label: 'Achievements' },
  { href: '/leaderboards', label: 'Leaderboards' },
] as const

function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function navClass(pathname: string, href: string): string {
  return isNavActive(pathname, href)
    ? 'medcess-nav-link bg-primary-50 text-primary-800 dark:bg-medcess-dark-muted dark:text-primary-200'
    : 'medcess-nav-link'
}

export default function Navbar() {
  const { data: session } = useSession()
  const pathname = usePathname() ?? ''
  const [mobileOpen, setMobileOpen] = useState(false)
  const homeHref = session?.user ? '/dashboard' : '/'

  return (
    <nav className="sticky top-0 z-40 bg-white/95 dark:bg-[#020817]/95 backdrop-blur-md border-b border-primary-100 dark:border-primary-400/20 shadow-medcess-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <MedcessLogo size="sm" variant="compact" showWordmark={false} href={homeHref} className="shrink-0 sm:hidden" />
            <MedcessLogo size="md" variant="full" href={homeHref} className="hidden shrink-0 bg-transparent sm:inline-flex" />
            <NavbarXpChip />
          </div>

          <div className="hidden min-w-0 items-center gap-1 md:flex">
            {navLinks.map(({ href, label }) => (
              <Link key={label} href={href} className={navClass(pathname, href)}>
                {label}
              </Link>
            ))}

            <AIUsageHeaderIndicator className="mx-3 flex shrink-0" />
            <SettingsMenu dismissed={mobileOpen} onOpen={() => setMobileOpen(false)} />
          </div>

          <div className="flex shrink-0 items-center gap-1.5 md:hidden">
            <AIUsageHeaderIndicator className="mx-2 hidden shrink-0 sm:flex" />
            <button
              type="button"
              className="btn-press rounded-xl border border-primary-200 p-2 text-primary-900 hover:bg-primary-50 dark:border-primary-400/30 dark:text-primary-100 dark:hover:bg-primary-900"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMobileOpen((o) => !o)}
            >
              {mobileOpen ? <X className="h-6 w-6" strokeWidth={2} /> : <Menu className="h-6 w-6" strokeWidth={2} />}
            </button>
            <SettingsMenu dismissed={mobileOpen} onOpen={() => setMobileOpen(false)} />
          </div>
        </div>

        {mobileOpen && (
          <div
            id="mobile-nav"
            className="md:hidden border-t border-slate-100 dark:border-[#14345C] py-3 space-y-1 pb-4 bg-white dark:bg-[#020817]"
          >
            {navLinks.map(({ href, label }) => (
              <Link
                key={label}
                href={href}
                className={`block rounded-xl px-3 py-2.5 text-base font-medium transition-colors ${
                  isNavActive(pathname, href)
                    ? 'bg-primary-50 text-primary-800 dark:bg-medcess-dark-muted dark:text-primary-200'
                    : 'text-medcess-navy hover:bg-primary-50 hover:text-primary-600 dark:text-slate-100 dark:hover:bg-medcess-dark-muted dark:hover:text-primary-200'
                }`}
                onClick={() => setMobileOpen(false)}
              >
                {label}
              </Link>
            ))}
            <div className="px-3 py-2 sm:hidden">
              <AIUsageHeaderIndicator className="shrink-0" />
            </div>
          </div>
        )}
      </div>
    </nav>
  )
}
