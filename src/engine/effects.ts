import type { Effect, GameData, StatKey } from '../data/schema'
import { check } from './conditions'
import { drawEvent, roll } from './events'
import { resolveId } from './ids'
import { addLog, makeEntry, type Moment } from './logbook'
import { buildContext, fill } from './text'
import type { Mode, RunState, Stats } from './state'

export { MAX_LOG } from './logbook'

function clampStat(stats: Stats, key: StatKey, value: number): number {
  const max: Record<StatKey, number> = {
    hp: stats.maxHp,
    oxygen: stats.maxOxygen,
    fuel: stats.maxFuel,
    money: Number.MAX_SAFE_INTEGER,
  }
  return Math.max(0, Math.min(max[key], value))
}

export function addStat(state: RunState, key: StatKey, amount: number): RunState {
  const value = clampStat(state.stats, key, state.stats[key] + amount)
  return { ...state, stats: { ...state.stats, [key]: value } }
}

export function addItem(state: RunState, item: string, n: number): RunState {
  const count = Math.max(0, (state.items[item] ?? 0) + n)
  const { [item]: _removed, ...rest } = state.items
  return { ...state, items: count > 0 ? { ...rest, [item]: count } : rest }
}

/** 場面や店を閉じたときに戻る遊び方 */
export function restMode(state: RunState): Mode {
  return state.poi === null ? { kind: 'space' } : { kind: 'explore' }
}

function addUnique(list: readonly string[], value: string): readonly string[] {
  return list.includes(value) ? list : [...list, value]
}

/** 宇宙へ飛び立つ。船は降りていた場所のすぐ外に出る。 */
function launch(state: RunState): RunState {
  const poi = state.setup.sector.pois.find((p) => p.id === state.poi)
  if (!poi) return { ...state, poi: null }
  const ship = { x: poi.x, y: poi.y + poi.r + 30, vx: 0, vy: 0, angle: -Math.PI / 2 }
  return { ...state, poi: null, ship, message: `${poi.name}を飛び立った。` }
}

/** 物語の場面が置かれた場所へ移る */
function land(state: RunState, beatId: string, data: GameData): RunState {
  const placement = state.setup.beats[beatId]
  const poi = state.setup.sector.pois.find((p) => p.id === placement?.poi)
  // 抽選で出番のない場面を指していたら、移らずにそのまま続ける
  if (!poi) return state
  const ship = { x: poi.x, y: poi.y + poi.r + 30, vx: 0, vy: 0, angle: -Math.PI / 2 }
  const area = poi.area ? data.areas[poi.area] : undefined
  if (!area) return { ...state, poi: null, ship }
  return { ...state, poi: poi.id, area: area.id, x: area.start.x, y: area.start.y, ship }
}

/** ID を書く欄。{identity} などの抽選結果に置き換える */
const ID_KEYS = ['flag', 'counter', 'give', 'take', 'discover', 'learn', 'ending', 'chapter', 'done', 'meet', 'leave', 'rejoin', 'land', 'goto', 'else'] as const

function resolveEffect(effect: Effect, state: RunState): Effect {
  if ('then' in effect) return effect
  const record = effect as Record<string, unknown>
  const changed = ID_KEYS.filter((k) => typeof record[k] === 'string' && (record[k] as string).includes('{'))
  if (changed.length === 0) return effect
  return { ...effect, ...Object.fromEntries(changed.map((k) => [k, resolveId(record[k] as string, state.setup)])) } as Effect
}

function addCounter(state: RunState, effect: Extract<Effect, { counter: string }>): RunState {
  const raw = (state.counters[effect.counter] ?? 0) + effect.add
  const value = Math.min(effect.max ?? Infinity, Math.max(effect.min ?? -Infinity, raw))
  return { ...state, counters: { ...state.counters, [effect.counter]: value } }
}

function writeLog(state: RunState, effect: Extract<Effect, { log: string }>, data: GameData, moment: Moment | undefined): RunState {
  const ctx = buildContext(state, data)
  const quote = effect.quote === undefined ? null : fill(effect.quote, ctx)
  return { ...state, log: addLog(state.log, makeEntry(state, fill(effect.log, ctx), quote, moment)) }
}

/** 条件・運で分かれる効果 */
function branch(state: RunState, effect: Extract<Effect, { then: Effect[] }>, data: GameData, moment: Moment | undefined): RunState {
  if ('if' in effect) return applyEffects(state, check(effect.if, state) ? effect.then : effect.else, data, moment)
  const dice = roll(state)
  return applyEffects(dice.state, dice.value < effect.chance ? effect.then : effect.else, data, moment)
}

/** 記録だけを変える効果（結末の後ろに書いても効く） */
function applyRecord(state: RunState, e: Effect, data: GameData, moment: Moment | undefined): RunState | null {
  if ('flag' in e) return { ...state, flags: { ...state.flags, [e.flag]: e.value ?? true } }
  if ('counter' in e) return addCounter(state, e)
  if ('stat' in e) return addStat(state, e.stat, e.add)
  if ('give' in e) return addItem(state, e.give, e.n ?? 1)
  if ('take' in e) return addItem(state, e.take, -(e.n ?? 1))
  if ('discover' in e) return { ...state, discovered: addUnique(state.discovered, e.discover) }
  if ('learn' in e) return { ...state, learned: addUnique(state.learned, e.learn) }
  if ('done' in e) return { ...state, flags: { ...state.flags, [`done:${e.done}`]: true } }
  if ('log' in e) return writeLog(state, e, data, moment)
  if ('meet' in e) return { ...state, met: addUnique(state.met, e.meet) }
  if ('leave' in e) return { ...state, left: addUnique(state.left, e.leave) }
  if ('rejoin' in e) return { ...state, left: state.left.filter((id) => id !== e.rejoin) }
  if ('then' in e) return branch(state, e, data, moment)
  return null
}

/** 遊び方（場面・場所）を変える効果 */
function applyMove(state: RunState, e: Effect, data: GameData): RunState {
  if ('ending' in e) return { ...state, mode: { kind: 'ending', ending: e.ending } }
  if ('chapter' in e) return { ...state, chapter: e.chapter }
  if ('launch' in e) return launch(state)
  if ('land' in e) return land(state, e.land, data)
  if ('shop' in e) return { ...state, mode: { kind: 'shop' } }
  if ('goto' in e) return { ...state, mode: { kind: 'scene', scene: e.goto } }
  if ('event' in e) {
    const draw = drawEvent(state, data, e.event)
    const scene = draw.event ? draw.event.scene : e.else
    return { ...draw.state, mode: { kind: 'scene', scene: resolveId(scene, state.setup) } }
  }
  return state
}

export function applyEffect(state: RunState, effect: Effect, data: GameData, moment?: Moment): RunState {
  const e = resolveEffect(effect, state)
  const recorded = applyRecord(state, e, data, moment)
  if (recorded !== null) return recorded
  // 結末を迎えた後は、場面や場所を動かす効果は無視する
  return state.mode.kind === 'ending' ? state : applyMove(state, e, data)
}

export function applyEffects(state: RunState, effects: readonly Effect[] | undefined, data: GameData, moment?: Moment): RunState {
  return (effects ?? []).reduce<RunState>((s, e) => applyEffect(s, e, data, moment), state)
}
