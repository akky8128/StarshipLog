import type { GameData } from '../data/schema'
import { land, landHere } from './arrival'
import { move, openShipMenu } from './move'
import { choose, enterScene } from './scene'
import { buy, closeShop, useItem } from './shop'
import { isStranded, travel } from './travel'
import type { Action, RunState } from './state'

export const MISHAP_COUNTER = 'mishap'

/**
 * 回り道（燃料切れ・大けが）の場面を始める。決まった回数を超えたら悲しい結末。
 * 大けがのときは、場面で手当てを受けるまでHPを1残しておく。
 */
function mishap(state: RunState, kind: 'fuel' | 'wounds', data: GameData): RunState {
  const { mishaps } = data.world
  const count = (state.counters[MISHAP_COUNTER] ?? 0) + 1
  if (count > mishaps.limit) return { ...state, mode: { kind: 'ending', ending: mishaps.ending } }
  const stats = kind === 'wounds' ? { ...state.stats, hp: Math.max(1, state.stats.hp) } : state.stats
  return { ...state, stats, counters: { ...state.counters, [MISHAP_COUNTER]: count }, mode: { kind: 'scene', scene: mishaps[kind] } }
}

/** 1手のあと：向かっていた寄港地に降り立ち、回り道が要るか確かめる（場面の途中では確かめない） */
export function settle(state: RunState, data: GameData): RunState {
  const free = state.mode.kind === 'explore' || state.mode.kind === 'route'
  if (!free) return state
  if (state.stats.hp <= 0) return mishap(state, 'wounds', data)
  if (state.mode.kind === 'route' && state.arriving) return landHere(state, data)
  if (state.mode.kind === 'route' && isStranded(state, data)) return mishap(state, 'fuel', data)
  return state
}

function dispatch(state: RunState, action: Action, data: GameData): RunState {
  switch (action.type) {
    case 'move':
      return move(state, action.dir, data)
    case 'choose':
      return choose(state, action.index, data)
    case 'travel':
      return travel(state, action.to, action.through ?? false, data)
    case 'land':
      return land(state, data)
    case 'shipMenu':
      return openShipMenu(state, data)
    case 'buy':
      return buy(state, action.product, data)
    case 'use':
      return useItem(state, action.item, data)
    case 'close':
      return closeShop(state)
  }
}

/** ゲームの状態を1手進める。元の状態は変えずに新しい状態を返す。 */
export function reduce(state: RunState, action: Action, data: GameData): RunState {
  if (state.mode.kind === 'ending') return state
  return enterScene(state, settle(dispatch(state, action, data), data), data)
}
