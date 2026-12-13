export type ShareSquare = 'hit' | 'miss'

export function formatDailyCaseNumber(caseNumber: number): string {
  return String(caseNumber).padStart(3, '0')
}

/**
 * Public Daily Case share text. The diagnosis and clues are not inputs, so they cannot leak.
 * Production shares point at medcess.org.
 */
export function buildDailyShareText(input: {
  caseNumber: number | null
  solved: boolean
  guessCount: number
  maxGuesses: number
  squares: ShareSquare[]
  streak: number
}): string {
  const numberLabel = input.caseNumber == null ? 'DAILY CASE' : `DAILY CASE #${formatDailyCaseNumber(input.caseNumber)}`
  const outcome = input.solved
    ? `Solved in ${input.guessCount}/${input.maxGuesses} guesses`
    : `Not solved · ${input.guessCount}/${input.maxGuesses} guesses`
  const board = input.squares.map((square) => (square === 'hit' ? '🟩' : '⬜')).join('')
  const lines = ['MEDCESS | ' + numberLabel, '', outcome]
  if (board) lines.push('', board)
  if (input.streak > 0) lines.push('', `🔥 ${input.streak}-day streak`)
  lines.push('', 'Play at https://medcess.org')
  return lines.join('\n')
}

export function shareSquares(
  guesses: { diagnosisId: string }[],
  answerId: string
): ShareSquare[] {
  return guesses.map((guess) => (guess.diagnosisId === answerId ? 'hit' : 'miss'))
}
