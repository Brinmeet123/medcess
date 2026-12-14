import { scenarios } from '@/data/scenarios'
import { scenarioForPlayer } from '@/lib/caseCatalog'
import ScenarioPlayer from '@/components/ScenarioPlayer'
import ScenarioAccessGate from '@/components/ScenarioAccessGate'
import { notFound } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getGuestSessionIdFromCookies } from '@/lib/ai/guestSession'
import { claimGuestProgressIfPresent } from '@/lib/progressClaim'

// Generate static params for all scenarios (required for static export)
export async function generateStaticParams() {
  return scenarios.map((scenario) => ({
    id: scenario.id,
  }))
}

type Props = {
  /** Next 14: object. Next 15+: Promise — normalize with Promise.resolve. */
  params: { id: string } | Promise<{ id: string }>
}

export default async function ScenarioPage({ params }: Props) {
  const { id } = await Promise.resolve(params)
  const scenario = scenarios.find((s) => s.id === id)

  if (!scenario) {
    notFound()
  }

  const session = await auth()
  const guestId = await getGuestSessionIdFromCookies()
  const claim =
    session?.user?.id && guestId ? await claimGuestProgressIfPresent(session.user.id, guestId) : null
  const saved = claim?.cases.find((row) => row.scenarioId === scenario.id) ?? null

  return (
    <ScenarioAccessGate scenarioId={scenario.id}>
      <ScenarioPlayer
        scenario={scenarioForPlayer(scenario)}
        savedNotice={saved ? { xpGranted: saved.xpGranted, action: saved.action } : null}
      />
    </ScenarioAccessGate>
  )
}

