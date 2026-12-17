import type { GameData } from '../data/schema'
import { move } from './move'
import { choose, enterScene } from './scene'
import { buy, closeShop, useItem } from './shop'
import { approach, fly, openShipMenu } from './space'
import type { Action, RunState } from './state'

/** HPが尽きたら、その周は終わり。死も結末のひとつ。 */
export function checkDeath(state: RunState, data: GameData): RunState {
  if (state.stats.hp > 0 || state.mode.kind === 'ending') return state
  const { oxygen, wounds } = data.world.deathEndings
  const ending = state.stats.oxygen <= 0 && state.poi !== null ? oxygen : wounds
  return { ...state, mode: { kind: 'ending', ending } }
}

function dispatch(state: RunState, action: Action, data: GameData): RunState {
  switch (action.type) {
    case 'move':
      return move(state, action.dir, data)
    case 'choose':
      return choose(state, action.index, data)
    case 'fly':
      return fly(state, action.input, action.dt, data)
    case 'approach':
      return approach(state, data)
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
  return checkDeath(enterScene(state, dispatch(state, action, data), data), data)
}
