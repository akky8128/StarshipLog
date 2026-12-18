import type { GameData } from '../data/schema'
import { currentArea } from './area'
import { tileAt, visibleObjects } from './map'
import type { Dir, RunState } from './state'

export interface Cell {
  readonly x: number
  readonly y: number
}

const DIRS: readonly [Dir, number, number][] = [
  ['up', 0, -1],
  ['down', 0, 1],
  ['left', -1, 0],
  ['right', 1, 0],
]

const keyOf = (x: number, y: number): string => `${x},${y}`

/** 来た道をたどって、始まりからの向きの並びにする */
function trace(prev: ReadonlyMap<string, readonly [string, Dir] | null>, from: string, last: Dir): Dir[] {
  const path: Dir[] = [last]
  let k = from
  for (let step = prev.get(k); step; step = prev.get(k)) {
    path.unshift(step[1])
    k = step[0]
  }
  return path
}

function search(state: RunState, data: GameData, target: Cell, avoidHazard: boolean): Dir[] | null {
  const area = currentArea(state, data)
  if (!area) return null
  const blocked = new Set(visibleObjects(state, data).map((o) => keyOf(o.x, o.y)))
  const prev = new Map<string, readonly [string, Dir] | null>([[keyOf(state.x, state.y), null]])
  const queue: [number, number][] = [[state.x, state.y]]
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i] as [number, number]
    for (const [dir, dx, dy] of DIRS) {
      const nx = x + dx
      const ny = y + dy
      // 行き先に入る（人や物なら、ぶつかる）一歩で道は終わる
      if (nx === target.x && ny === target.y) return trace(prev, keyOf(x, y), dir)
      const key = keyOf(nx, ny)
      const tile = tileAt(area, nx, ny)
      if (!tile?.walkable || blocked.has(key) || prev.has(key) || (avoidHazard && tile.hazard)) continue
      prev.set(key, [keyOf(x, y), dir])
      queue.push([nx, ny])
    }
  }
  return null
}

/**
 * 地上でタップした所までの道。床なら最短で歩き、人や物なら隣まで歩いて最後の一歩でぶつかる（話す・調べる）。
 * 危険な地形は回り道できるなら避ける。行けない所（壁・地図の外）なら null、今いる所なら空。
 */
export function walkPath(state: RunState, data: GameData, target: Cell): Dir[] | null {
  const area = currentArea(state, data)
  if (!area) return null
  if (target.x === state.x && target.y === state.y) return []
  const isObject = visibleObjects(state, data).some((o) => o.x === target.x && o.y === target.y)
  if (!isObject && !tileAt(area, target.x, target.y)?.walkable) return null
  return search(state, data, target, true) ?? search(state, data, target, false)
}
