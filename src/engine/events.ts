import type { EventSite, GameData, GameEvent } from '../data/schema'
import { check } from './conditions'
import { createRng, deriveSeed } from './rng'
import type { RunState } from './state'

export function eventFlag(eventId: string): string {
  return `event:${eventId}`
}

export function eligibleEvents(state: RunState, data: GameData, site: EventSite): GameEvent[] {
  const all = data.events[state.setup.story] ?? []
  const open = all.filter((e) => e.at === site && (e.repeat || !state.flags[eventFlag(e.id)]) && check(e.when, state))
  if (open.length === 0) return []
  const top = Math.max(...open.map((e) => e.priority ?? 0))
  return open.filter((e) => (e.priority ?? 0) === top)
}

export interface Draw {
  readonly state: RunState
  readonly event: GameEvent | null
}

/** 出来事を1つ引く。引いたら通し番号を進め、同じ出来事が二度出ないよう印をつける。 */
export function drawEvent(state: RunState, data: GameData, site: EventSite): Draw {
  const candidates = eligibleEvents(state, data, site)
  const advanced = { ...state, nonce: state.nonce + 1 }
  if (candidates.length === 0) return { state: advanced, event: null }
  const rng = createRng(deriveSeed(state.seed, state.nonce))
  const total = candidates.reduce((sum, e) => sum + (e.weight ?? 1), 0)
  let roll = rng.next() * total
  const event = candidates.find((e) => (roll -= e.weight ?? 1) < 0) ?? (candidates[candidates.length - 1] as GameEvent)
  return { state: { ...advanced, flags: { ...advanced.flags, [eventFlag(event.id)]: true } }, event }
}

/** 0〜1 の乱数を1つ使う（着陸時に出来事が起きるか、など） */
export function roll(state: RunState): { state: RunState; value: number } {
  const value = createRng(deriveSeed(state.seed, state.nonce)).next()
  return { state: { ...state, nonce: state.nonce + 1 }, value }
}
