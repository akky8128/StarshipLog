import type { Closure, GameData } from '../data/schema'
import { check } from './conditions'
import { buildContext, fill } from './text'
import type { Poi, RunState } from './state'

function closureAt(closure: Closure, poi: Poi, state: RunState): boolean {
  const { at } = closure
  if (at === 'start') return poi.id === state.setup.startPoi
  if ('beat' in at) return state.setup.beats[at.beat]?.poi === poi.id
  return poi.area === at.area
}

function closureFor(state: RunState, data: GameData, poi: Poi, what: 'land' | 'shop'): Closure | undefined {
  const closures = data.stories[state.setup.story]?.closures ?? []
  return closures.find((c) => c.block.includes(what) && closureAt(c, poi, state) && check(c.when, state))
}

/** その場所が今、降りることと店のどちらかを閉ざしているか（文は作らない。毎フレーム呼んでも軽い） */
export function isClosed(state: RunState, data: GameData, poi: Poi): boolean {
  return blocks(state, data, poi.id, 'land') || blocks(state, data, poi.id, 'shop')
}

/** その場所が今、降りること（land）や店（shop）を閉ざしているか（文は作らない） */
export function blocks(state: RunState, data: GameData, poiId: string, what: 'land' | 'shop'): boolean {
  const poi = state.setup.sector.pois.find((p) => p.id === poiId)
  return poi !== undefined && closureFor(state, data, poi, what) !== undefined
}

/**
 * その場所が今、降りること（land）や店（shop）を閉ざしているか。
 * 閉ざしていれば、その時に出す文を返す。
 */
export function closedText(state: RunState, data: GameData, poiId: string, what: 'land' | 'shop'): string | null {
  const poi = state.setup.sector.pois.find((p) => p.id === poiId)
  const found = poi ? closureFor(state, data, poi, what) : undefined
  if (!poi || !found) return null
  // 宇宙から降りようとした時も、{here} はその場所の名前にする
  return fill(found.text, { ...buildContext(state, data), here: poi.name })
}
