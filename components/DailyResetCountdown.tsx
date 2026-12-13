'use client'

import { useEffect, useState } from 'react'

export default function DailyResetCountdown({ resetsAt }: { resetsAt: string }) {
  const [label, setLabel] = useState('Next Daily Case at midnight UTC')

  useEffect(() => {
    const tick = () => {
      const remaining = new Date(resetsAt).getTime() - Date.now()
      if (remaining <= 0) {
        setLabel('A new Daily Case is ready')
        return
      }
      const hours = Math.floor(remaining / 3_600_000)
      const minutes = Math.floor((remaining % 3_600_000) / 60_000)
      setLabel(`Next Daily Case in ${hours}h ${minutes}m`)
    }
    tick()
    const timer = window.setInterval(tick, 30_000)
    return () => window.clearInterval(timer)
  }, [resetsAt])

  return <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
}
