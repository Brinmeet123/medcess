import {
  Award,
  BookOpen,
  ClipboardPlus,
  Compass,
  Crosshair,
  Crown,
  Gem,
  GraduationCap,
  HeartPulse,
  Medal,
  Microscope,
  Ribbon,
  Shield,
  Stethoscope,
  Trophy,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<number, LucideIcon> = {
  1: Compass,
  2: BookOpen,
  3: GraduationCap,
  4: ClipboardPlus,
  5: Stethoscope,
  6: HeartPulse,
  7: Shield,
  8: Award,
  9: Microscope,
  10: Crosshair,
  11: Medal,
  12: Ribbon,
  13: Crown,
  14: Gem,
  15: Trophy,
}

export default function RankIcon({ level, className }: { level: number; className?: string }) {
  const Icon = ICONS[level] ?? Compass
  return <Icon className={className} aria-hidden="true" />
}
