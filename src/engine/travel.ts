import type { GameData, PlaceInfo } from '../data/gameData'
import type { RouteHazard } from '../data/schemaWorld'
import { pickTransit, startTransit } from './arrival'
import { jumpTime } from './clock'
import { check } from './conditions'
import { addStat } from './effects'
import { perksOf } from './perks'
import { edgeKey, nextNodes, nodeById, nodePlace } from './route'
import type { RouteNode, RunState } from './state'

export { nodePlace }

/** 1回の移動にかかるもの */
export interface Leg {
  readonly fuel: number
  readonly shipDays: number
  readonly homeDays: number
  /** 星系の間を渡るか */
  readonly jump: boolean
  readonly ly: number
}

export function legCost(from: PlaceInfo, to: PlaceInfo, data: GameData): Leg {
  const t = data.world.travel
  if (from.system === to.system) {
    const au = Math.abs(from.orbit - to.orbit)
    const days = t.localDaysBase + Math.round(t.localDaysPerAu * au)
    return { fuel: t.localFuelBase + Math.round(t.localFuelPerAu * au), shipDays: days, homeDays: days, jump: false, ly: 0 }
  }
  const a = data.systems[from.system]
  const b = data.systems[to.system]
  const ly = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  const time = jumpTime(ly, t)
  return { fuel: t.jumpFuelBase + Math.round(t.jumpFuelPerLy * ly), ...time, jump: true, ly: Math.round(ly * 10) / 10 }
}

/** 航路図に出す、次の寄港地への行き方 */
export interface TravelOption {
  readonly node: RouteNode
  readonly place: PlaceInfo
  readonly leg: Leg
  readonly hazard: RouteHazard | null
  /** 突っ切った時に受ける傷 */
  readonly throughHp: number
  /** 迂回できるか（燃料が足りるか） */
  readonly canDetour: boolean
  /** 行けない理由（行けるなら null） */
  readonly blocked: string | null
}

/** 今の寄港地を出られない理由（物語を済ませていない、など）。出られるなら null。 */
export function leaveBlock(state: RunState, data: GameData): string | null {
  const node = nodeById(state.setup.route, state.node)
  const stop = node?.stop ? data.scenarios[state.setup.scenario]?.route.find((r) => 'stop' in r && r.stop === node.stop) : undefined
  if (!stop || !('stop' in stop) || check(stop.leaveWhen, state)) return null
  return stop.leaveText ?? 'まだここでやることがある。'
}

export function travelOptions(state: RunState, data: GameData): TravelOption[] {
  const from = nodePlace(state, data)
  if (!from) return []
  const block = leaveBlock(state, data)
  const shield = perksOf(state, data).shield
  return nextNodes(state.setup.route, state.node).flatMap((node) => {
    const place = data.places[node.place]
    if (!place) return []
    const leg = legCost(from, place, data)
    const hazardId = state.setup.route.hazards[edgeKey(state.node, node.id)]
    const hazard = data.world.hazards.find((h) => h.id === hazardId) ?? null
    const throughHp = hazard ? Math.round(hazard.through.hp * (1 - shield)) : 0
    const fuel = state.stats.fuel
    const canDetour = hazard === null || fuel >= leg.fuel + hazard.detour.fuel
    const blocked = block ?? (fuel < leg.fuel ? '燃料が足りない' : null)
    return [{ node, place, leg, hazard, throughHp, canDetour, blocked }]
  })
}

/** 燃料が尽きて、どこへも行けず、ここで燃料も買えないか */
export function isStranded(state: RunState, data: GameData): boolean {
  const options = travelOptions(state, data)
  if (options.length === 0 || leaveBlock(state, data) !== null) return false
  if (options.some((o) => o.blocked === null)) return false
  const place = nodePlace(state, data)
  const sellsFuel = (place?.shop ?? []).includes('fuel')
  return !(sellsFuel && state.stats.money >= state.setup.fuelPrice)
}

/** 次の寄港地へ飛ぶ。危険のある航路では、突っ切るか迂回するかを選ぶ。 */
export function travel(state: RunState, to: string, through: boolean, data: GameData): RunState {
  if (state.mode.kind !== 'route') return state
  const option = travelOptions(state, data).find((o) => o.node.id === to)
  if (!option || option.blocked !== null) return state
  const detour = option.hazard !== null && !(through || !option.canDetour)
  const extraFuel = detour && option.hazard ? option.hazard.detour.fuel : 0
  const extraDays = detour && option.hazard ? option.hazard.detour.days : 0
  const hurt = option.hazard && !detour ? option.throughHp : 0
  const paid = addStat(addStat(state, 'fuel', -(option.leg.fuel + extraFuel)), 'hp', -hurt)
  const note = option.hazard ? (detour ? `${option.hazard.name}を迂回した。` : `${option.hazard.name}を突っ切った（HP-${hurt}）。`) : ''
  const moved: RunState = {
    ...paid,
    node: to,
    visited: [...state.visited, to],
    landed: false,
    arriving: true,
    clock: { ship: state.clock.ship + option.leg.shipDays + extraDays, home: state.clock.home + option.leg.homeDays + extraDays },
    message: `${option.place.name}へ向かった。${note}`,
  }
  const transit = pickTransit(moved, data, option.leg.jump)
  return transit ? startTransit(moved, transit) : moved
}
