const MAJOR = new Set(['epic', 'legendary'])

/** Confetti is for a level change or a major badge, not for every completed case. */
export function celebrationConfetti(input: { leveledUp: boolean; rarities: readonly string[] }): boolean {
  if (input.leveledUp) return true
  return input.rarities.some((rarity) => MAJOR.has(rarity))
}
