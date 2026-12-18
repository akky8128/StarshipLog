import type { GameData } from '../data/schema'
import { currentArea } from './area'
import { enterBeat, enterEvent } from './beats'
import { addStat } from './effects'
import { delta, objectAt, tileAt, type PlacedObject } from './map'
import { perksOf } from './perks'
import type { Dir, RunState } from './state'

function interact(state: RunState, obj: PlacedObject, data: GameData): RunState {
  if (obj.beat) return enterBeat(state, obj.beat)
  if (obj.event) return enterEvent(state, obj.event)
  if (obj.kind === 'ship') return boardShip(state, data)
  if (obj.kind === 'shop') return { ...state, mode: { kind: 'shop' } }
  if (obj.scene === null) return state
  return { ...state, mode: { kind: 'scene', scene: obj.scene } }
}

/** 船に戻る。船の中で酸素を満タンにしてから、船内の場面を開く。 */
export function boardShip(state: RunState, data: GameData): RunState {
  const { oxygen, maxOxygen } = state.stats
  const refilled = oxygen < maxOxygen ? { ...addStat(state, 'oxygen', maxOxygen - oxygen), message: '船に戻り、酸素を補給した。' } : state
  const scene = data.scenarios[state.setup.scenario]?.shipScene
  return scene ? { ...refilled, mode: { kind: 'scene', scene } } : refilled
}

/** 宇宙（航路図）から船内の場面を開く */
export function openShipMenu(state: RunState, data: GameData): RunState {
  if (state.mode.kind !== 'route') return state
  const scene = data.scenarios[state.setup.scenario]?.shipScene
  return scene ? { ...state, message: null, mode: { kind: 'scene', scene } } : state
}

function breathe(state: RunState, safe: boolean, safeAll: boolean, data: GameData): RunState {
  if (safe || safeAll) return state
  if (state.stats.oxygen <= 0) {
    const hurt = addStat(state, 'hp', -data.world.oxygenOutDamage)
    return { ...hurt, message: `酸素がない！ 息が苦しい……（HP-${data.world.oxygenOutDamage}）` }
  }
  if (state.steps % perksOf(state, data).oxygenEvery !== 0) return state
  return addStat(state, 'oxygen', -1)
}

function hazard(state: RunState, isHazard: boolean, data: GameData): RunState {
  const area = currentArea(state, data)
  if (!isHazard || !area?.hazard) return state
  if (perksOf(state, data).hazardImmune) {
    return { ...state, message: `${area.hazard.name}の中を進む。防護服のおかげで無事だ。` }
  }
  const hurt = addStat(state, 'hp', -area.hazard.damage)
  return { ...hurt, message: `${area.hazard.name}で${area.hazard.damage}のダメージ！` }
}

/** 1マス動く。物にぶつかったら話しかけたり調べたりする。 */
export function move(state: RunState, dir: Dir, data: GameData): RunState {
  if (state.mode.kind !== 'explore') return state
  const area = currentArea(state, data)
  if (!area) return state
  const [dx, dy] = delta(dir)
  const nx = state.x + dx
  const ny = state.y + dy
  const cleared = { ...state, message: null }
  const obj = objectAt(state, data, nx, ny)
  if (obj) return interact(cleared, obj, data)
  const tile = tileAt(area, nx, ny)
  if (!tile || !tile.walkable) return cleared
  const moved = { ...cleared, x: nx, y: ny, steps: state.steps + 1 }
  return hazard(breathe(moved, tile.safe, area.safeAll, data), tile.hazard, data)
}
