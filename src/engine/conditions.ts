import type { Condition } from '../data/schema'
import { resolveId } from './ids'
import type { RunState } from './state'

function inRange(value: number, gte?: number, lte?: number): boolean {
  return (gte === undefined || value >= gte) && (lte === undefined || value <= lte)
}

function placeKind(state: RunState): string | null {
  if (state.poi === null) return null
  return state.setup.sector.pois.find((p) => p.id === state.poi)?.kind ?? null
}

/** 条件を満たすか。条件がなければ常に真。ID には {identity} などの抽選結果を使える。 */
export function check(cond: Condition | undefined, state: RunState): boolean {
  if (cond === undefined) return true
  const id = (raw: string): string => resolveId(raw, state.setup)
  if ('all' in cond) return cond.all.every((c) => check(c, state))
  if ('any' in cond) return cond.any.some((c) => check(c, state))
  if ('not' in cond) return !check(cond.not, state)
  if ('flag' in cond) return (state.flags[id(cond.flag)] ?? false) === (cond.is ?? true)
  if ('counter' in cond) return inRange(state.counters[id(cond.counter)] ?? 0, cond.gte, cond.lte)
  if ('item' in cond) return (state.items[id(cond.item)] ?? 0) > 0 === (cond.has ?? true)
  if ('stat' in cond) return inRange(state.stats[cond.stat], cond.gte, cond.lte)
  if ('pick' in cond) return state.setup.picks[cond.pick] === cond.is
  if ('chapter' in cond) return state.chapter === cond.chapter
  if ('place' in cond) return placeKind(state) === cond.place
  if ('area' in cond) return state.poi !== null && state.area === cond.area
  if ('docked' in cond) return (state.poi !== null) === cond.docked
  if ('seen' in cond) return state.seen.includes(id(cond.seen)) === (cond.is ?? true)
  if ('left' in cond) return state.left.includes(id(cond.left))
  if ('afford' in cond) return (state.stats.money >= state.setup.fuelPrice) === (cond.is ?? true)
  return state.met.includes(id(cond.met))
}

/**
 * 周を作る時点（抽選だけが決まっている時点）で、条件の真偽が決まるか。
 * 抽選の条件だけで決まれば true / false、それ以外を含んで決まらなければ null。
 */
export function checkPicksOnly(cond: Condition | undefined, picks: Readonly<Record<string, string>>): boolean | null {
  if (cond === undefined) return true
  if ('pick' in cond) return picks[cond.pick] === cond.is
  if ('not' in cond) {
    const inner = checkPicksOnly(cond.not, picks)
    return inner === null ? null : !inner
  }
  if ('all' in cond) {
    const parts = cond.all.map((c) => checkPicksOnly(c, picks))
    return parts.includes(false) ? false : parts.every((p) => p === true) ? true : null
  }
  if ('any' in cond) {
    const parts = cond.any.map((c) => checkPicksOnly(c, picks))
    return parts.includes(true) ? true : parts.every((p) => p === false) ? false : null
  }
  return null
}
