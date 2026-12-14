import { scenarios } from '@/data/scenarios'
import ScenarioList from '@/components/ScenarioList'
import { publicCaseCards } from '@/lib/caseCatalog'
import { auth } from '@/lib/auth'
import { pickLearningCases } from '@/lib/recommendCase'
import { getScenarioSummariesForUser } from '@/lib/scenarioMastery'

export default async function ScenariosPage() {
  const session = await auth()
  const cards = publicCaseCards(scenarios)
  let recommendedId: string | null = null
  let progressByScenario: Record<
    string,
    {
      status: string
      bestScore: number | null
      lastAttemptScore: number | null
      bestOutOf: 200 | null
      lastOutOf: 200 | null
    }
  > = {}
  if (session?.user?.id) {
    try {
      const summaries = await getScenarioSummariesForUser(
        session.user.id,
        scenarios.map((s) => s.id)
      )
      progressByScenario = Object.fromEntries(
        scenarios.map((s) => {
          const sum = summaries.get(s.id)!
          return [
            s.id,
            {
              status: sum.displayStatus,
              bestScore: sum.bestScore,
              lastAttemptScore: sum.lastAttemptScore,
              bestOutOf: sum.bestOutOf,
              lastOutOf: sum.lastOutOf,
            },
          ]
        })
      )
      const completed = new Set(scenarios.filter((item) => summaries.get(item.id)?.displayStatus === 'completed').map((item) => item.id))
      const best = new Map(
        scenarios.flatMap((item) => {
          const score = summaries.get(item.id)?.bestScore
          return score == null ? [] : [[item.id, score] as const]
        })
      )
      recommendedId = pickLearningCases({
        cases: scenarios.map((item) => ({
          id: item.id,
          title: item.title,
          specialty: item.specialty,
          difficulty: item.difficulty,
          estimatedMinutes: item.estimatedMinutes,
          chiefComplaint: item.patientPersona.chiefComplaint,
          age: item.patientPersona.age ?? null,
        })),
        completedIds: completed,
        inProgress: scenarios
          .filter((item) => summaries.get(item.id)?.displayStatus === 'in_progress')
          .map((item) => ({ id: item.id, updatedAt: 0 })),
        bestPoints: best,
      }).recommended?.id ?? null
    } catch (e) {
      console.error('[scenarios] progress load failed (cases still listed):', e)
    }
  }

  return <ScenarioList scenarios={cards} progressByScenario={progressByScenario} recommendedId={recommendedId} />
}

