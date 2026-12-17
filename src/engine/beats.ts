import type { Beat, GameData } from '../data/schema'
import { check } from './conditions'
import { resolveId } from './text'
import type { BeatPlacement, RunState } from './state'

export interface PlacedBeat {
  readonly beat: Beat
  readonly placement: BeatPlacement
}

export function doneFlag(beatId: string): string {
  return `done:${beatId}`
}

/** 今の章で、まだ済んでいない物語の場面か */
export function beatVisible(beat: Beat, state: RunState): boolean {
  const chapters = Array.isArray(beat.chapter) ? beat.chapter : [beat.chapter]
  return chapters.includes(state.chapter) && !state.flags[doneFlag(beat.id)] && check(beat.when, state)
}

export function visibleBeats(state: RunState, data: GameData): PlacedBeat[] {
  const story = data.stories[state.setup.story]
  if (!story) return []
  return story.beats
    .filter((beat) => beatVisible(beat, state))
    .flatMap((beat) => {
      const placement = state.setup.beats[beat.id]
      return placement ? [{ beat, placement }] : []
    })
}

/** 物語の場面に入る。keep でなければ、入った時点で済んだことにする。 */
export function enterBeat(state: RunState, beat: Beat): RunState {
  const flags = beat.keep ? state.flags : { ...state.flags, [doneFlag(beat.id)]: true }
  return { ...state, flags, mode: { kind: 'scene', scene: resolveId(beat.scene, state.setup) } }
}

/** その場所に、まだ物語の場面が残っているか（これから現れるものも含む） */
export function hasPendingBeat(state: RunState, data: GameData, poiId: string): boolean {
  const story = data.stories[state.setup.story]
  if (!story) return false
  return story.beats.some((b) => state.setup.beats[b.id]?.poi === poiId && !state.flags[doneFlag(b.id)])
}
