import { diagnosisCatalog, type DiagnosisItem } from '@/data/diagnosisCatalog'

export type DiagnosisMatch =
  | { status: 'blank' }
  | { status: 'unrecognized' }
  | { status: 'matched'; diagnosisId: string; label: string }

const catalogById = new Map<string, DiagnosisItem>(diagnosisCatalog.map((dx) => [dx.id, dx]))

/**
 * Common abbreviations and lay names. Exact normalized match only.
 * Applied after the catalog index so a deliberate alias is not dropped as ambiguous.
 */
const CURATED_ALIASES: Record<string, string> = {
  'heart attack': 'stemi',
  mi: 'stemi',
  'acute mi': 'stemi',
  'myocardial infarction': 'stemi',
  'st elevation mi': 'stemi',
  stemi: 'stemi',
  nstemi: 'nstemi',
  sah: 'subarachnoid_hemorrhage',
  'subarachnoid bleed': 'subarachnoid_hemorrhage',
  'subarachnoid haemorrhage': 'subarachnoid_hemorrhage',
  'pulmonary embolus': 'pe',
  'blood clot in the lung': 'pe',
  'blood clot in lung': 'pe',
  appy: 'appendicitis',
  'acute appendicitis': 'appendicitis',
  gerd: 'gerd',
  reflux: 'gerd',
  'acid reflux': 'gerd',
  dka: 'dka',
  'diabetic ketoacidosis': 'dka',
  'septic shock': 'sepsis',
}

export function normalizeDiagnosisQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function addAlias(map: Map<string, Set<string>>, key: string, id: string) {
  const normalized = normalizeDiagnosisQuery(key)
  if (!normalized) return
  let bucket = map.get(normalized)
  if (!bucket) {
    bucket = new Set()
    map.set(normalized, bucket)
  }
  bucket.add(id)
}

function buildUniqueAliases(): Map<string, string> {
  const buckets = new Map<string, Set<string>>()
  for (const dx of diagnosisCatalog) {
    addAlias(buckets, dx.id.replace(/_/g, ' '), dx.id)
    addAlias(buckets, dx.name, dx.id)
    addAlias(buckets, dx.name.replace(/\([^)]*\)/g, ' '), dx.id)
    for (const match of dx.name.matchAll(/\(([^)]+)\)/g)) {
      addAlias(buckets, match[1], dx.id)
    }
  }

  const unique = new Map<string, string>()
  for (const [key, ids] of buckets) {
    if (ids.size === 1) unique.set(key, [...ids][0])
  }
  for (const [key, id] of Object.entries(CURATED_ALIASES)) {
    if (catalogById.has(id)) unique.set(normalizeDiagnosisQuery(key), id)
  }
  return unique
}

const uniqueAliases = buildUniqueAliases()
const searchTermsById = new Map<string, string[]>()
for (const [term, id] of uniqueAliases) {
  const terms = searchTermsById.get(id) ?? []
  terms.push(term)
  searchTermsById.set(id, terms)
}
const suggestionCatalog = diagnosisCatalog.map((dx) => {
  const name = normalizeDiagnosisQuery(dx.name)
  return { dx, name, terms: [name, ...(searchTermsById.get(dx.id) ?? [])] }
})

export function diagnosisLabel(id: string): string | null {
  return catalogById.get(id)?.name ?? null
}

export function matchDiagnosisGuess(raw: string, extraAliases?: Record<string, string>): DiagnosisMatch {
  const normalized = normalizeDiagnosisQuery(raw)
  if (!normalized) return { status: 'blank' }

  if (extraAliases) {
    for (const [alias, id] of Object.entries(extraAliases)) {
      if (normalizeDiagnosisQuery(alias) !== normalized) continue
      const label = diagnosisLabel(id)
      if (label) return { status: 'matched', diagnosisId: id, label }
    }
  }

  const asId = normalized.replace(/ /g, '_')
  const direct = catalogById.get(asId) ?? catalogById.get(normalized)
  if (direct) return { status: 'matched', diagnosisId: direct.id, label: direct.name }

  const id = uniqueAliases.get(normalized)
  if (!id) return { status: 'unrecognized' }
  const label = diagnosisLabel(id)
  if (!label) return { status: 'unrecognized' }
  return { status: 'matched', diagnosisId: id, label }
}

/**
 * Generic catalog search across names and aliases, independent of any puzzle.
 */
export function suggestDiagnoses(query: string, limit = 8): { id: string; name: string }[] {
  const normalized = normalizeDiagnosisQuery(query)
  if (!normalized) return []

  const ranked: { dx: DiagnosisItem; rank: number }[] = []
  const exactId = uniqueAliases.get(normalized)
  for (const { dx, name, terms } of suggestionCatalog) {
    if (dx.id === exactId) ranked.push({ dx, rank: 0 })
    else if (name.startsWith(normalized)) ranked.push({ dx, rank: 1 })
    else if (terms.some((term) => term.startsWith(normalized) || term.includes(` ${normalized}`))) {
      ranked.push({ dx, rank: 2 })
    } else if (terms.some((term) => term.includes(normalized))) {
      ranked.push({ dx, rank: 3 })
    }
  }

  ranked.sort((a, b) => a.rank - b.rank || a.dx.name.localeCompare(b.dx.name))
  return ranked.slice(0, limit).map(({ dx }) => ({ id: dx.id, name: dx.name }))
}
