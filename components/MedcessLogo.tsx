import Link from 'next/link'
import { APP_NAME } from '@/lib/branding'
import MedcessECGIcon from '@/components/brand/MedcessECGIcon'

type Size = 'sm' | 'md' | 'lg' | 'xl'

const fullHeights: Record<Size, number> = {
  sm: 42,
  md: 48,
  lg: 72,
  xl: 100,
}

type Props = {
  size?: Size
  variant?: 'full' | 'compact'
  showWordmark?: boolean
  href?: string | null
  className?: string
  /** Soft cyan glow behind the stacked logo in dark mode. */
  glow?: boolean
}

function CompactLogo({ size, showWordmark }: { size: Size; showWordmark: boolean }) {
  const iconClass = size === 'lg' ? 'h-9 w-auto' : size === 'md' ? 'h-8 w-auto' : 'h-7 w-auto'
  const textClass = size === 'lg' ? 'text-2xl' : size === 'md' ? 'text-xl' : 'text-lg'

  return (
    <>
      <MedcessECGIcon className={iconClass} decorative={showWordmark} />
      {showWordmark && <span className={`medcess-wordmark ${textClass}`}>{APP_NAME}</span>}
    </>
  )
}

function FullLogo({ size, glow }: { size: Size; glow: boolean }) {
  const height = fullHeights[size]

  return (
    <span
      className={`inline-flex shrink-0 flex-col items-center justify-center ${glow ? 'medcess-logo-glow-host' : ''}`}
      style={{ minHeight: height, rowGap: height * 0.045 }}
    >
      <span className="medcess-logo-mark block" style={{ width: height * 1.15 }}>
        <MedcessECGIcon className="block h-auto w-full" decorative />
      </span>
      <span className="medcess-wordmark" style={{ fontSize: height * 0.32 }}>{APP_NAME}</span>
    </span>
  )
}

export function MedcessLogoMark({ size = 'md' }: { size?: Size }) {
  const iconClass = size === 'lg' ? 'h-10 w-auto' : size === 'md' ? 'h-8 w-auto' : 'h-7 w-auto'
  return <MedcessECGIcon className={iconClass} />
}

export default function MedcessLogo({
  size = 'md',
  variant = 'full',
  showWordmark = true,
  href = '/',
  className = '',
  glow = false,
}: Props) {
  const inner =
    variant === 'compact' ? (
      <CompactLogo size={size} showWordmark={showWordmark} />
    ) : (
      <FullLogo size={size} glow={glow} />
    )

  const layout = `inline-flex items-center gap-2.5 ${className}`

  if (href) {
    return (
      <Link href={href} aria-label={APP_NAME} className={`${layout} hover:opacity-90 transition-opacity duration-200`}>
        {inner}
      </Link>
    )
  }

  return <span className={layout}>{inner}</span>
}
