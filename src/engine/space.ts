import type { GameData } from '../data/schema'
import { beatVisible, enterBeat, hasPendingBeat, visibleBeats } from './beats'
import { closedText, isClosed } from './closures'
import { addStat } from './effects'
import { drawEvent, roll } from './events'
import { perksOf } from './perks'
import { distance } from './sector'
import { fuelPrice } from './shop'
import { resolveId } from './text'
import type { FlyInput, Hazard, Poi, RunState, Ship } from './state'

/** 着陸したときに出来事が起きる確率 */
export const LAND_EVENT_CHANCE = 0.5
/** 逆噴射の強さ（前進に対する割合） */
const REVERSE = 0.6
/** これより遅く、燃料も無く、近くに何も無ければ漂流とみなす */
const ADRIFT_SPEED = 3
const MAX_DT = 0.1
/** 燃料が尽きたとき、姿勢制御で毎秒これだけの割合ずつ減速する（いつまでも流され続けないように） */
const NO_FUEL_DRAG = 0.7

export function usedFlag(poiId: string): string {
  return `used:${poiId}`
}

export function speedOf(ship: Ship): number {
  return Math.hypot(ship.vx, ship.vy)
}

/** 宇宙で見えている場所。信号は使い終わると消え、物語の場面を待つ信号はその時まで隠れる。 */
export function visiblePois(state: RunState, data: GameData): Poi[] {
  return state.setup.sector.pois.filter((poi) => {
    if (poi.kind !== 'signal') return true
    if (state.flags[usedFlag(poi.id)]) return false
    if (!hasPendingBeat(state, data, poi.id)) return true
    return visibleBeats(state, data).some(({ placement }) => placement.poi === poi.id)
  })
}

/** 船のすぐ近くにある場所（着陸・調査できる） */
export function nearbyPoi(state: RunState, data: GameData): Poi | null {
  const { approach } = data.world.flight
  const near = visiblePois(state, data).filter((p) => distance(p, state.ship) <= p.r + approach)
  return near.sort((a, b) => distance(a, state.ship) - distance(b, state.ship))[0] ?? null
}

export function hazardAt(state: RunState): Hazard | null {
  return state.setup.sector.hazards.find((h) => distance(h, state.ship) <= h.r) ?? null
}

/** 今の章の物語の場面がある場所（宇宙の画面で印をつける） */
export function goalPois(state: RunState, data: GameData): Set<string> {
  return new Set(visibleBeats(state, data).map(({ placement }) => placement.poi))
}

function steer(ship: Ship, input: FlyInput, canThrust: boolean, dt: number, data: GameData): Ship {
  const f = data.world.flight
  const angle = ship.angle + input.turn * f.turnRate * dt
  const power = !canThrust ? 0 : input.thrust === 1 ? 1 : input.thrust === -1 ? -REVERSE : 0
  const drag = Math.max(0, 1 - (canThrust ? f.drag : NO_FUEL_DRAG) * dt)
  let vx = (ship.vx + Math.cos(angle) * f.accel * power * dt) * drag
  let vy = (ship.vy + Math.sin(angle) * f.accel * power * dt) * drag
  const speed = Math.hypot(vx, vy)
  if (speed > f.maxSpeed) {
    vx = (vx / speed) * f.maxSpeed
    vy = (vy / speed) * f.maxSpeed
  }
  return { x: ship.x + vx * dt, y: ship.y + vy * dt, vx, vy, angle }
}

/** 星域の端では止まる */
function keepInside(ship: Ship, width: number, height: number): Ship {
  const x = Math.max(0, Math.min(width, ship.x))
  const y = Math.max(0, Math.min(height, ship.y))
  return { ...ship, x, y, vx: x === ship.x ? ship.vx : 0, vy: y === ship.y ? ship.vy : 0 }
}

/** 端数を持ち越しながら、整数の量だけ数値を減らす */
function drain(state: RunState, key: 'fuel' | 'hp', acc: 'fuelAcc' | 'hurtAcc', amount: number): RunState {
  const total = state[acc] + amount
  const whole = Math.floor(total)
  const next = { ...state, [acc]: total - whole }
  return whole > 0 ? addStat(next, key, -whole) : next
}

/** 宇宙を少しだけ進める。画面の1コマごとに呼ぶ。 */
export function fly(state: RunState, input: FlyInput, rawDt: number, data: GameData): RunState {
  if (state.mode.kind !== 'space') return state
  const dt = Math.max(0, Math.min(MAX_DT, rawDt))
  const f = data.world.flight
  const { sector } = state.setup
  const ship = keepInside(steer(state.ship, input, state.stats.fuel > 0, dt, data), sector.width, sector.height)
  let next: RunState = { ...state, ship }
  if (input.thrust !== 0 && state.stats.fuel > 0) next = drain(next, 'fuel', 'fuelAcc', f.fuelPerSec * dt)
  const hazard = hazardAt(next)
  if (hazard?.kind === 'asteroid') {
    next = drain(next, 'hp', 'hurtAcc', f.asteroidDamagePerSec * (1 - perksOf(next, data).shield) * dt)
  }
  if (hazard?.kind === 'storm') next = drain(next, 'fuel', 'fuelAcc', f.stormFuelPerSec * dt)
  if (isStranded(next, data)) {
    const scene = data.stories[state.setup.story]?.adriftScene ?? data.world.adriftScene
    return { ...next, mode: { kind: 'scene', scene } }
  }
  return next
}

/** 燃料が尽きて止まり、近くに調べられる信号も、買える値段の燃料を売る場所もない */
export function isStranded(state: RunState, data: GameData): boolean {
  if (state.stats.fuel > 0 || speedOf(state.ship) >= ADRIFT_SPEED) return false
  const near = nearbyPoi(state, data)
  if (near === null) return true
  if (near.kind === 'signal') return false
  const sellsFuel = !isClosed(state, data, near) && near.area ? (data.areas[near.area]?.shop?.includes('fuel') ?? false) : false
  return !(sellsFuel && state.stats.money >= fuelPrice(state))
}

function landOn(state: RunState, poi: Poi, data: GameData): RunState {
  const area = poi.area ? data.areas[poi.area] : undefined
  if (!area) return state
  const closed = closedText(state, data, poi.id, 'land')
  if (closed !== null) return { ...state, ship: { ...state.ship, vx: 0, vy: 0 }, message: closed }
  const landed: RunState = {
    ...state,
    poi: poi.id,
    area: area.id,
    x: area.start.x,
    y: area.start.y,
    ship: { ...state.ship, vx: 0, vy: 0 },
    mode: { kind: 'explore' },
    message: `${area.name}に降り立った。`,
  }
  const chance = roll(landed)
  if (chance.value >= LAND_EVENT_CHANCE) return chance.state
  const draw = drawEvent(chance.state, data, 'land')
  return draw.event ? { ...draw.state, mode: { kind: 'scene', scene: resolveId(draw.event.scene, state.setup) } } : draw.state
}

function scanSignal(state: RunState, poi: Poi, data: GameData): RunState {
  const stopped = { ...state, ship: { ...state.ship, vx: 0, vy: 0 } }
  const story = data.stories[state.setup.story]
  const beat = story?.beats.find((b) => state.setup.beats[b.id]?.poi === poi.id && beatVisible(b, state))
  if (beat) return enterBeat(stopped, beat)
  const draw = drawEvent(stopped, data, 'signal')
  const used = { ...draw.state, flags: { ...draw.state.flags, [usedFlag(poi.id)]: true } }
  if (!draw.event) return { ...used, message: '信号は途切れた。もう何も聞こえない。' }
  return { ...used, mode: { kind: 'scene', scene: resolveId(draw.event.scene, state.setup) } }
}

/** 近くの場所に降りる、または信号を調べる */
export function approach(state: RunState, data: GameData): RunState {
  if (state.mode.kind !== 'space') return state
  const poi = nearbyPoi(state, data)
  if (!poi) return state
  const cleared = { ...state, message: null }
  return poi.kind === 'signal' ? scanSignal(cleared, poi, data) : landOn(cleared, poi, data)
}

/** 宇宙で船内（仲間と話す、休む、持ち物）を開く */
export function openShipMenu(state: RunState, data: GameData): RunState {
  if (state.mode.kind !== 'space') return state
  const scene = data.stories[state.setup.story]?.shipScene
  return scene ? { ...state, mode: { kind: 'scene', scene } } : state
}
