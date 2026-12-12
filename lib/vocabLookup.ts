export const VOCAB_LOOKUP_EVENT = 'medcess-vocab-lookup'

export type VocabLookupDetail = {
  text: string
  caseId?: string
  source?: string
  mode?: 'vocab' | 'simplify'
}

export function requestVocabLookup(detail: VocabLookupDetail) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<VocabLookupDetail>(VOCAB_LOOKUP_EVENT, { detail }))
}

export function clueWords(text: string): string[] {
  const seen = new Set<string>()
  const words: string[] = []
  for (const raw of text.split(/[^\p{L}\p{N}+'-]+/u)) {
    const word = raw.replace(/^['-]+|['-]+$/g, '')
    if (word.length < 2) continue
    const key = word.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    words.push(word)
  }
  return words
}
