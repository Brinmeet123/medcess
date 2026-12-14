'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { CalendarDays, House, Stethoscope, Trophy, UserRound } from 'lucide-react'

function active(pathname: string, href: string): boolean {
  const path = href.split('#')[0]
  if (path === '/scenarios') return pathname === '/scenarios'
  if (path === '/achievements') return pathname === '/achievements' || pathname.startsWith('/journey')
  if (path === '/profile' || path === '/login') return pathname === path
  return pathname === path
}

export default function MobileBottomNav() {
  const pathname = usePathname() ?? ''
  const playingCase = /^\/scenarios\/[^/]+$/.test(pathname)
  const { data: session } = useSession()
  const signedIn = Boolean(session?.user)
  const home = signedIn ? '/dashboard' : '/'
  const daily = signedIn ? '/dashboard#daily-case' : '/#daily-case'
  const profile = signedIn ? '/profile' : '/login'
  const items = [
    { href: home, label: 'Home', icon: House },
    { href: '/scenarios', label: 'Cases', icon: Stethoscope },
    { href: daily, label: 'Daily', icon: CalendarDays },
    { href: '/achievements', label: 'Progress', icon: Trophy },
    { href: profile, label: signedIn ? 'Profile' : 'Sign in', icon: UserRound },
  ]

  if (playingCase) return null

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-primary-100 bg-white/95 backdrop-blur-md dark:border-primary-400/20 dark:bg-[#020817]/95 md:hidden"
      aria-label="Primary"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const selected = item.label === 'Daily' ? false : item.label === 'Home' ? pathname === home : active(pathname, item.href)
          const Icon = item.icon
          return (
            <li key={item.label}>
              <Link
                href={item.href}
                className={`flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-bold transition-colors ${
                  selected ? 'text-primary-700 dark:text-primary-300' : 'text-slate-500 hover:text-primary-800 dark:text-slate-400 dark:hover:text-primary-100'
                }`}
                aria-current={selected ? 'page' : undefined}
              >
                <Icon className="h-5 w-5" strokeWidth={selected ? 2.4 : 2} aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
