import type { GameData } from '../data/schema'
import type { Beat, GameEvent } from '../data/schemaStory'
import { check } from './conditions'
import { resolveId } from './text'
import type { RunState } from './state'

export function doneFlag(beatId: string): string {
  return `done:${beatId}`
}

/** 今の章で、まだ済んでいない物語の場面か */
export function beatVisible(beat: Beat, state: RunState): boolean {
  const chapters = Array.isArray(beat.chapter) ? beat.chapter : [beat.chapter]
  return chapters.includes(state.chapter) && !state.flags[doneFlag(beat.id)] && check(beat.when, state)
}

/** 今いる固定の寄港地に出ている物語の場面 */
export function beatsHere(state: RunState, data: GameData): Beat[] {
  const node = state.setup.route.nodes.find((n) => n.id === state.node)
  if (!node?.stop) return []
  return (data.scenarios[state.setup.scenario]?.beats ?? []).filter((b) => b.stop === node.stop && beatVisible(b, state))
}

/** 物語の場面に入る。keep でなければ、入った時点で済んだことにする。 */
export function enterBeat(state: RunState, beat: Beat): RunState {
  const flags = beat.keep ? state.flags : { ...state.flags, [doneFlag(beat.id)]: true }
  return { ...state, flags, mode: { kind: 'scene', scene: resolveId(beat.scene, state.setup) } }
}

/** 今いる寄港地に置かれた、まだ結んでいない道中のイベント */
export function eventHere(state: RunState, data: GameData): GameEvent | null {
  const node = state.setup.route.nodes.find((n) => n.id === state.node)
  const event = node?.event ? data.events[node.event] : undefined
  if (!event || state.resolved[event.id] !== undefined || !check(event.when, state)) return null
  return event
}

export function enterEvent(state: RunState, event: GameEvent): RunState {
  return { ...state, mode: { kind: 'scene', scene: event.scene } }
}
