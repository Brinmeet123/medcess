'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Compass, Info, LogIn, LogOut, Moon, Settings, Sun, UserRound } from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'
import { logoutUser } from '@/lib/clientLogout'

type Props = {
  /** Closes the menu when the mobile nav opens. */
  dismissed?: boolean
  onOpen?: () => void
}

export default function SettingsMenu({ dismissed = false, onOpen }: Props) {
  const { data: session, status } = useSession()
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const [present, setPresent] = useState(false)
  const [shown, setShown] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const signedIn = status === 'authenticated' && Boolean(session?.user)

  useEffect(() => {
    if (dismissed) setOpen(false)
  }, [dismissed])

  useEffect(() => {
    if (open) {
      setPresent(true)
      const frame = requestAnimationFrame(() => setShown(true))
      return () => cancelAnimationFrame(frame)
    }
    setShown(false)
    const timer = window.setTimeout(() => setPresent(false), 160)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle() {
    setOpen((current) => {
      const next = !current
      if (next) onOpen?.()
      return next
    })
  }

  const itemClass =
    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-primary-50 hover:text-primary-800 dark:text-slate-100 dark:hover:bg-medcess-dark-muted dark:hover:text-primary-100'

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="btn-press rounded-xl border border-primary-200 p-2 text-primary-900 transition-colors hover:bg-primary-50 dark:border-primary-400/30 dark:text-primary-100 dark:hover:bg-primary-900"
        aria-label="Settings"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={toggle}
      >
        <Settings className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
      </button>
      {present && (
        <div
          id={menuId}
          role="menu"
          aria-label="Settings"
          className={`absolute right-0 top-full z-50 mt-2 w-[min(16rem,calc(100vw-1.5rem))] origin-top-right rounded-2xl border border-slate-200 bg-white p-1.5 shadow-medcess-sm transition duration-150 ease-out motion-reduce:transition-none dark:border-medcess-dark-border dark:bg-medcess-dark-card ${
            shown ? 'scale-100 opacity-100' : 'pointer-events-none scale-95 opacity-0'
          }`}
        >
          {signedIn && (
            <Link href="/profile" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
              <UserRound className="h-4 w-4 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden="true" />
              Profile
            </Link>
          )}
          {signedIn && (
            <Link href="/journey" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
              <Compass className="h-4 w-4 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden="true" />
              Specialty journey
            </Link>
          )}
          <Link href="/about" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
            <Info className="h-4 w-4 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden="true" />
            About
          </Link>
          <div className="my-1 h-px bg-slate-100 dark:bg-medcess-dark-border" />
          <div className="px-2 py-2" role="group" aria-label="Appearance">
            <p className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Appearance</p>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-medcess-dark-muted">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={theme !== 'dark'}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
                  theme !== 'dark'
                    ? 'bg-white text-primary-800 shadow-sm dark:bg-primary-800 dark:text-white'
                    : 'text-slate-600 hover:text-primary-800 dark:text-slate-300 dark:hover:text-white'
                }`}
                onClick={() => setTheme('light')}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                Light
              </button>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={theme === 'dark'}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
                  theme === 'dark'
                    ? 'bg-white text-primary-800 shadow-sm dark:bg-primary-800 dark:text-white'
                    : 'text-slate-600 hover:text-primary-800 dark:text-slate-300 dark:hover:text-white'
                }`}
                onClick={() => setTheme('dark')}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Dark
              </button>
            </div>
          </div>
          {signedIn ? (
            <>
              <div className="my-1 h-px bg-slate-100 dark:bg-medcess-dark-border" />
              <button type="button" role="menuitem" className={`${itemClass} text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-200`} onClick={() => void logoutUser()}>
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                Log Out
              </button>
            </>
          ) : status !== 'loading' ? (
            <>
              <div className="my-1 h-px bg-slate-100 dark:bg-medcess-dark-border" />
              <Link href="/login" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                <LogIn className="h-4 w-4 shrink-0 text-primary-700 dark:text-primary-300" aria-hidden="true" />
                Sign in
              </Link>
            </>
          ) : null}
        </div>
      )}
    </div>
  )
}
