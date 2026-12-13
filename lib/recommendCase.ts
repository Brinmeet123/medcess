export type LearningCase = {
  id: string
  title: string
  specialty: string
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced'
  estimatedMinutes: number
  chiefComplaint: string
  age: number | null
}

const DIFFICULTY_RANK = { Beginner: 0, Intermediate: 1, Advanced: 2 } as const

export function targetDifficulty(
  completedCount: number,
  averagePoints: number | null
): LearningCase['difficulty'] {
  if (completedCount < 2 || averagePoints == null || averagePoints < 120) return 'Beginner'
  if (averagePoints < 160) return 'Intermediate'
  return 'Advanced'
}

export function pickLearningCases(input: {
  cases: LearningCase[]
  completedIds: ReadonlySet<string>
  inProgress: { id: string; updatedAt: number }[]
  bestPoints: ReadonlyMap<string, number>
}): { resume: LearningCase | null; recommended: LearningCase | null } {
  const byId = new Map(input.cases.map((item) => [item.id, item]))
  const resume = input.inProgress
    .filter((item) => !input.completedIds.has(item.id) && byId.has(item.id))
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
    .map((item) => byId.get(item.id)!)[0] ?? null

  const completedBySpecialty = new Map<string, number>()
  for (const item of input.cases) {
    if (!input.completedIds.has(item.id)) continue
    completedBySpecialty.set(item.specialty, (completedBySpecialty.get(item.specialty) ?? 0) + 1)
  }

  const scores = [...input.bestPoints.values()]
  const average = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null
  const target = targetDifficulty(input.completedIds.size, average)

  const recommended =
    input.cases
      .filter((item) => !input.completedIds.has(item.id) && item.id !== resume?.id)
      .sort((a, b) => {
        const specialtyDelta =
          (completedBySpecialty.get(a.specialty) ?? 0) - (completedBySpecialty.get(b.specialty) ?? 0)
        if (specialtyDelta !== 0) return specialtyDelta
        const difficultyDelta =
          Math.abs(DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[target]) -
          Math.abs(DIFFICULTY_RANK[b.difficulty] - DIFFICULTY_RANK[target])
        if (difficultyDelta !== 0) return difficultyDelta
        return a.id.localeCompare(b.id)
      })[0] ?? null

  return { resume, recommended }
}
