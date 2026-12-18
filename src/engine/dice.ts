import { createRng, deriveSeed } from './rng'
import type { RunState } from './state'

/** 0〜1 の乱数を1つ使う。使うたびに通し番号を進める。 */
export function roll(state: RunState): { state: RunState; value: number } {
  const value = createRng(deriveSeed(state.seed, state.nonce)).next()
  return { state: { ...state, nonce: state.nonce + 1 }, value }
}
