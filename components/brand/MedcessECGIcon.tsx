'use client'

import { useId } from 'react'
import { MEDCESS_COLORS, MEDCESS_ECG } from '@/lib/brandTheme'

/** ECG heartbeat mark — matches official Medcess logo stroke & gradient. */
type Props = {
  className?: string
  /** Stroke width in SVG user units (viewBox height 32). */
  strokeWidth?: number
  title?: string
  decorative?: boolean
}

export default function MedcessECGIcon({
  className = 'h-8 w-auto',
  strokeWidth = MEDCESS_ECG.strokeWidth,
  title = 'Medcess',
  decorative = false,
}: Props) {
  const gradientId = useId().replace(/:/g, '')

  return (
    <svg
      className={className}
      viewBox={MEDCESS_ECG.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined}
    >
      {!decorative && <title>{title}</title>}
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={MEDCESS_COLORS.cyan} />
          <stop offset="45%" stopColor={MEDCESS_COLORS.bright} />
          <stop offset="100%" stopColor={MEDCESS_COLORS.royal} />
        </linearGradient>
      </defs>
      <path
        d={MEDCESS_ECG.path}
        stroke={`url(#${gradientId})`}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
