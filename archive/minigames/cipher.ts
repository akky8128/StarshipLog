import { createRng } from '../engine/rng'
import type { CipherState, Difficulty } from './types'

/** 異星の記号。数字（0〜5）で扱い、表示の時にこの記号に置き換える。 */
export const CIPHER_SYMBOLS = ['◇', '○', '△', '□', '☆', '◎'] as const
export const CODE_LENGTH = 4

const BASE_ATTEMPTS: Record<Difficulty, number> = { 1: 10, 2: 8, 3: 7 }

export interface CipherOptions {
  readonly difficulty: Difficulty
  readonly bonusAttempts: number
  /** 冷凍睡眠者は古い記号をひとつ読める（正体の手がかり） */
  readonly revealFirst: boolean
}

export function createCipher(seed: number, options: CipherOptions): CipherState {
  const rng = createRng(seed)
  const code = Array.from({ length: CODE_LENGTH }, () => rng.int(0, CIPHER_SYMBOLS.length - 1))
  return {
    kind: 'cipher',
    code,
    symbolCount: CIPHER_SYMBOLS.length,
    attemptsLeft: BASE_ATTEMPTS[options.difficulty] + options.bonusAttempts,
    history: [],
    hint: options.revealFirst ? { position: 0, symbol: code[0] as number } : null,
    status: 'playing',
  }
}

export function scoreGuess(code: readonly number[], guess: readonly number[]): { exact: number; near: number } {
  let exact = 0
  const codeRest = new Map<number, number>()
  const guessRest = new Map<number, number>()
  code.forEach((c, i) => {
    const g = guess[i] as number
    if (c === g) {
      exact++
    } else {
      codeRest.set(c, (codeRest.get(c) ?? 0) + 1)
      guessRest.set(g, (guessRest.get(g) ?? 0) + 1)
    }
  })
  let near = 0
  guessRest.forEach((count, symbol) => {
    near += Math.min(count, codeRest.get(symbol) ?? 0)
  })
  return { exact, near }
}

function isValidGuess(state: CipherState, guess: readonly number[]): boolean {
  return (
    guess.length === state.code.length &&
    guess.every((g) => Number.isInteger(g) && g >= 0 && g < state.symbolCount)
  )
}

export function guessCipher(state: CipherState, guess: readonly number[]): CipherState {
  if (state.status !== 'playing' || !isValidGuess(state, guess)) return state
  const { exact, near } = scoreGuess(state.code, guess)
  const attemptsLeft = state.attemptsLeft - 1
  const status = exact === state.code.length ? 'won' : attemptsLeft <= 0 ? 'lost' : 'playing'
  return {
    ...state,
    attemptsLeft,
    history: [...state.history, { guess: [...guess], exact, near }],
    status,
  }
}
