import { BookOpen, Compass, HeartPulse, Shield, Star, type LucideIcon } from 'lucide-react'
import type { PublicMark } from '@/lib/avatars'

const ICONS: Record<Exclude<Extract<PublicMark, { kind: 'icon' }>['id'], never>, LucideIcon> = {
  pulse: HeartPulse,
  book: BookOpen,
  compass: Compass,
  shield: Shield,
  star: Star,
}

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-12 w-12 text-sm',
}

export default function PlayerMark({
  mark,
  size = 'sm',
  label = 'Avatar',
}: {
  mark: PublicMark
  size?: keyof typeof SIZES
  label?: string
}) {
  if (mark.kind === 'hidden') return null
  const named = label ? { 'aria-label': label } : { 'aria-hidden': true as const }
  const box = `grid shrink-0 place-items-center rounded-xl bg-primary-800 font-black text-white ${SIZES[size]}`
  if (mark.kind === 'photo') {
    return (
      <span
        role={label ? 'img' : undefined}
        {...named}
        className={`block shrink-0 rounded-xl bg-cover bg-center ${SIZES[size]}`}
        style={{ backgroundImage: `url(${JSON.stringify(mark.url)})` }}
      />
    )
  }
  if (mark.kind === 'icon') {
    const Icon = ICONS[mark.id]
    return (
      <span className={box} role={label ? 'img' : undefined} {...named}>
        <Icon className={size === 'md' ? 'h-5 w-5' : 'h-4 w-4'} aria-hidden="true" />
      </span>
    )
  }
  return (
    <span className={box} {...named}>
      {mark.text}
    </span>
  )
}
