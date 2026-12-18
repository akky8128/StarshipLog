import type { Condition } from '../data/schema'
import { yearsOf } from './clock'
import { resolveId } from './ids'
import type { RouteNode, RunState } from './state'

function inRange(value: number, gte?: number, lte?: number): boolean {
  return (gte === undefined || value >= gte) && (lte === undefined || value <= lte)
}

function nodeOf(state: RunState): RouteNode | undefined {
  return state.setup.route.nodes.find((n) => n.id === state.node)
}

/** 寄港地にまつわる条件 */
function checkWhere(cond: Condition, state: RunState): boolean | null {
  const node = nodeOf(state)
  if ('place' in cond) return node?.kind === cond.place
  if ('at' in cond) return node?.place === cond.at
  if ('system' in cond) return node?.system === cond.system
  if ('stop' in cond) return node?.stop === cond.stop
  if ('landed' in cond) return state.landed === cond.landed
  return null
}

/** 条件を満たすか。条件がなければ常に真。ID には {identity} などの抽選結果を使える。 */
export function check(cond: Condition | undefined, state: RunState): boolean {
  if (cond === undefined) return true
  const id = (raw: string): string => resolveId(raw, state.setup)
  if ('all' in cond) return cond.all.every((c) => check(c, state))
  if ('any' in cond) return cond.any.some((c) => check(c, state))
  if ('not' in cond) return !check(cond.not, state)
  const where = checkWhere(cond, state)
  if (where !== null) return where
  if ('flag' in cond) return (state.flags[id(cond.flag)] ?? false) === (cond.is ?? true)
  if ('counter' in cond) return inRange(state.counters[id(cond.counter)] ?? 0, cond.gte, cond.lte)
  if ('item' in cond) return (state.items[id(cond.item)] ?? 0) > 0 === (cond.has ?? true)
  if ('stat' in cond) return inRange(state.stats[cond.stat], cond.gte, cond.lte)
  if ('pick' in cond) return state.setup.picks[cond.pick] === cond.is
  if ('chapter' in cond) return state.chapter === cond.chapter
  if ('seen' in cond) return state.seen.includes(id(cond.seen)) === (cond.is ?? true)
  if ('left' in cond) return state.left.includes(id(cond.left))
  if ('afford' in cond) return (state.stats.money >= state.setup.fuelPrice) === (cond.is ?? true)
  if ('job' in cond) return state.setup.job === cond.job
  if ('clock' in cond) return inRange(yearsOf(state.clock[cond.clock]), cond.gteYears, cond.lteYears)
  if ('resolved' in cond) {
    const outcome = state.resolved[id(cond.resolved)]
    return cond.is === undefined ? outcome !== undefined : outcome === cond.is
  }
  return 'met' in cond ? state.met.includes(id(cond.met)) : false
}
