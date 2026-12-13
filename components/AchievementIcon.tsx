import {
  Activity,
  Award,
  Brain,
  Bug,
  CalendarDays,
  Droplet,
  Flag,
  Flame,
  Heart,
  Search,
  Shield,
  Sparkles,
  Star,
  Stethoscope,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  activity: Activity,
  award: Award,
  brain: Brain,
  bone: Activity,
  bug: Bug,
  calendar: CalendarDays,
  droplet: Droplet,
  flag: Flag,
  flame: Flame,
  hand: Users,
  heart: Heart,
  scalpel: Activity,
  search: Search,
  shield: Shield,
  siren: Activity,
  spark: Sparkles,
  star: Star,
  stethoscope: Stethoscope,
  trophy: Trophy,
  users: Users,
}

export default function AchievementIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Award
  return <Icon className={className} aria-hidden="true" />
}

export function rarityClass(rarity: string): string {
  if (rarity === 'legendary') {
    return 'border-primary-400 bg-primary-800 text-white dark:border-primary-300 dark:bg-primary-800'
  }
  if (rarity === 'epic') {
    return 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-300/70 dark:bg-amber-950/50 dark:text-amber-50'
  }
  if (rarity === 'rare') {
    return 'border-primary-300 bg-primary-50 text-primary-950 dark:border-primary-400/50 dark:bg-primary-900/70 dark:text-primary-50'
  }
  return 'border-slate-200 bg-white text-slate-900 dark:border-medcess-dark-border dark:bg-medcess-dark-card dark:text-slate-50'
}

export function rarityLabelClass(rarity: string): string {
  if (rarity === 'legendary') return 'text-primary-100'
  if (rarity === 'epic') return 'text-amber-700 dark:text-amber-200'
  if (rarity === 'rare') return 'text-primary-700 dark:text-primary-200'
  return 'text-slate-500 dark:text-slate-300'
}
