import { diagnosisCatalog } from '@/data/diagnosisCatalog'
import type { Scenario, ScenarioDifficulty } from '@/data/scenarios'
import { maxListedCaseXp } from '@/lib/xp'

/** Fields a case card may show before the learner opens the case. */
export type PublicCaseCard = {
  id: string
  title: string
  chiefComplaint: string
  age: number | null
  presentation: string
  specialty: string
  difficulty: ScenarioDifficulty
  estimatedMinutes: number
  potentialXp: number
  /** Position in the library. Higher means added later. */
  addedIndex: number
}

export type SpoilerField = 'title' | 'description' | 'cardTeaser' | 'objectives'

export type SpoilerFinding = {
  scenarioId: string
  field: SpoilerField
  reason: 'diagnosis' | 'result'
}

const RESULT_PHRASE =
  /\b(ct|mri|x-ray|ultrasound|biopsy|troponin|ecg|ekg|culture)\b[^.?\n]{0,48}\b(shows|reveals|confirms|positive|elevated|diagnostic|normal|negative|clear)\b/i

function unique(values: string[]): string[] {
  const seen = new Set<string>()
  const phrases: string[] = []
  for (const value of values) {
    const phrase = value.trim()
    const key = phrase.toLowerCase()
    if (phrase.length < 5 || seen.has(key)) continue
    seen.add(key)
    phrases.push(phrase)
  }
  return phrases
}

/** Names and phrases that must stay off library cards. The case itself keeps them. */
export function hiddenAnswerPhrases(scenario: Scenario): string[] {
  const phrases: string[] = []
  for (const option of scenario.diagnosisOptions ?? []) {
    if (option.isCorrect) phrases.push(option.name)
  }
  for (const override of scenario.dxOverrides ?? []) {
    if (override.yield !== 'correct') continue
    const diagnosis = diagnosisCatalog.find((item) => item.id === override.dxId)
    if (!diagnosis) continue
    phrases.push(diagnosis.name)
    const short = diagnosis.name.split('(')[0]?.trim() ?? ''
    if (short.length >= 8) phrases.push(short)
  }
  for (const line of scenario.aiInstructions.doNotRevealDirectly) {
    const cleaned = line.replace(/^this is (a |an )?/i, '').replace(/\.$/, '').trim()
    if (cleaned.length >= 6) phrases.push(cleaned)
  }
  return unique(phrases)
}

function mentions(text: string, phrases: string[]): boolean {
  const haystack = text.toLowerCase()
  return phrases.some((phrase) => haystack.includes(phrase.toLowerCase()))
}

export function spoilerFindings(scenario: Scenario): SpoilerFinding[] {
  const phrases = hiddenAnswerPhrases(scenario)
  const fields: { field: SpoilerField; text: string }[] = [
    { field: 'title', text: scenario.title },
    { field: 'description', text: scenario.description },
    { field: 'cardTeaser', text: scenario.cardTeaser },
    { field: 'objectives', text: scenario.objectives.join(' ') },
  ]
  const findings: SpoilerFinding[] = []
  for (const field of fields) {
    if (mentions(field.text, phrases)) findings.push({ scenarioId: scenario.id, field: field.field, reason: 'diagnosis' })
    if (field.field !== 'objectives' && RESULT_PHRASE.test(field.text)) {
      findings.push({ scenarioId: scenario.id, field: field.field, reason: 'result' })
    }
  }
  return findings
}

function openingPresentation(scenario: Scenario): string {
  const age = scenario.patientPersona.age
  const who = age != null ? `${age}-year-old patient` : 'Patient'
  const complaint = scenario.patientPersona.chiefComplaint.trim()
  return `${who}. ${complaint}`
}

/** Library card copy. Spoiling sentences stay inside the case and are not copied here. */
export function publicCaseCard(scenario: Scenario, addedIndex: number): PublicCaseCard {
  const findings = spoilerFindings(scenario)
  const blocked = new Set(findings.filter((finding) => finding.field !== 'objectives').map((finding) => finding.field))
  const title = blocked.has('title') ? scenario.patientPersona.chiefComplaint : scenario.title
  let presentation = scenario.description
  if (blocked.has('description') || blocked.has('cardTeaser') || blocked.has('title')) {
    presentation = openingPresentation(scenario)
  }
  return {
    id: scenario.id,
    title,
    chiefComplaint: scenario.patientPersona.chiefComplaint,
    age: scenario.patientPersona.age ?? null,
    presentation,
    specialty: scenario.specialty,
    difficulty: scenario.difficulty,
    estimatedMinutes: scenario.estimatedMinutes,
    potentialXp: maxListedCaseXp(scenario.difficulty),
    addedIndex,
  }
}

export function publicCaseCards(scenarios: readonly Scenario[]): PublicCaseCard[] {
  return scenarios.map((scenario, index) => publicCaseCard(scenario, index))
}

/** Text that is allowed to reach the case library. */
export function publicCaseText(card: PublicCaseCard): string {
  return [card.title, card.presentation, card.chiefComplaint].join('\n')
}

/**
 * The player still receives the case it needs to run. Answer labels, teaching
 * points, and debrief copy stay on the server until scoring.
 */
export function scenarioForPlayer<T extends Scenario>(scenario: T): T {
  return {
    ...scenario,
    teachingPoints: [],
    debriefConfig: undefined,
    finalDxId: undefined,
    diagnosisOptions: scenario.diagnosisOptions?.map((option) => ({
      ...option,
      isCorrect: false,
      explanation: '',
    })),
    dxOverrides: scenario.dxOverrides?.map((override) => ({
      ...override,
      yield: 'irrelevant' as const,
      explanation: '',
    })),
    aiInstructions: {
      ...scenario.aiInstructions,
      doNotRevealDirectly: [],
    },
  }
}

const DIFFICULTY_RANK: Record<ScenarioDifficulty, number> = {
  Beginner: 0,
  Intermediate: 1,
  Advanced: 2,
}

export type LibrarySort = 'added' | 'difficulty' | 'recommended' | 'xp' | 'completed'

export function sortLibraryCards(
  cards: readonly PublicCaseCard[],
  sort: LibrarySort,
  progress: Readonly<Record<string, { status?: string; bestScore?: number | null }>>,
  recommendedId: string | null
): PublicCaseCard[] {
  const copy = [...cards]
  const statusRank = (id: string) => {
    const status = progress[id]?.status
    if (status === 'completed') return 0
    if (status === 'in_progress') return 1
    return 2
  }
  copy.sort((a, b) => {
    if (sort === 'difficulty') {
      return DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty] || a.title.localeCompare(b.title)
    }
    if (sort === 'xp') return b.potentialXp - a.potentialXp || a.title.localeCompare(b.title)
    if (sort === 'completed') {
      const status = statusRank(a.id) - statusRank(b.id)
      if (status !== 0) return status
      return (progress[b.id]?.bestScore ?? -1) - (progress[a.id]?.bestScore ?? -1) || a.title.localeCompare(b.title)
    }
    if (sort === 'recommended') {
      if (a.id === recommendedId) return -1
      if (b.id === recommendedId) return 1
      return statusRank(b.id) - statusRank(a.id) || a.title.localeCompare(b.title)
    }
    return b.addedIndex - a.addedIndex || a.title.localeCompare(b.title)
  })
  return copy
}
