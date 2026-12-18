import type { Point } from '../data/schema'
import type { Rng } from './rng'
import { TILES } from './tiles'

// 地図の自動生成で使う道具。生成の途中だけ書き換える格子（Grid）を扱う。

export type Grid = string[][]

export const keyOf = (x: number, y: number): string => `${x},${y}`

export function makeGrid(w: number, h: number, ch: string): Grid {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => ch))
}

export function toRows(grid: Grid): string[] {
  return grid.map((row) => row.join(''))
}

export function cellAt(grid: Grid, x: number, y: number): string | undefined {
  return grid[y]?.[x]
}

export function setCell(grid: Grid, x: number, y: number, ch: string): void {
  const row = grid[y]
  if (row && x >= 0 && x < row.length) row[x] = ch
}

export function walkableCell(grid: Grid, x: number, y: number): boolean {
  const ch = cellAt(grid, x, y)
  return ch !== undefined && (TILES[ch]?.walkable ?? false)
}

const STEPS: readonly (readonly [number, number])[] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
]

/** 歩ける所だけを通る、start からの歩数。blocked のマスは通れない。 */
export function walkDistances(grid: Grid, start: Point, blocked: ReadonlySet<string> = new Set()): Map<string, number> {
  const dist = new Map<string, number>([[keyOf(start.x, start.y), 0]])
  const queue: Point[] = [start]
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i] as Point
    const d = dist.get(keyOf(p.x, p.y)) as number
    STEPS.forEach(([dx, dy]) => {
      const x = p.x + dx
      const y = p.y + dy
      const k = keyOf(x, y)
      if (dist.has(k) || blocked.has(k) || !walkableCell(grid, x, y)) return
      dist.set(k, d + 1)
      queue.push({ x, y })
    })
  }
  return dist
}

/** 周りの8マスのうち、歩けるマスの数（開けた所ほど大きい） */
export function openness(grid: Grid, x: number, y: number): number {
  let n = 0
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx !== 0 || dy !== 0) && walkableCell(grid, x + dx, y + dy)) n++
  return n
}

export const chebyshev = (a: Point, b: Point): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
const manhattan = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

/**
 * 候補から、start と互いからなるべく遠いマスを count 個選ぶ（遠い順に1つずつ）。
 * start からは歩数で、選んだマスからは直線の近さで測る。
 */
export function spreadOut(rng: Rng, candidates: readonly Point[], dist: ReadonlyMap<string, number>, count: number): Point[] {
  const chosen: Point[] = []
  for (let i = 0; i < count; i++) {
    const scored = candidates
      .filter((c) => chosen.every((p) => chebyshev(p, c) >= 3))
      .map((c) => {
        const fromStart = dist.get(keyOf(c.x, c.y)) ?? 0
        const fromChosen = Math.min(Infinity, ...chosen.map((p) => manhattan(p, c)))
        return { c, score: Math.min(fromStart, fromChosen) + rng.next() * 2 }
      })
    const best = scored.reduce<{ c: Point; score: number } | null>((top, s) => (top === null || s.score > top.score ? s : top), null)
    if (!best) break
    chosen.push(best.c)
  }
  return chosen
}

/** 物をすべて置いても、start からどの物にも歩いて近づけるか（物は通れない） */
export function everyObjectReachable(grid: Grid, start: Point, objects: readonly Point[]): boolean {
  const blocked = new Set(objects.map((o) => keyOf(o.x, o.y)))
  const dist = walkDistances(grid, start, blocked)
  return objects.every((o) => STEPS.some(([dx, dy]) => dist.has(keyOf(o.x + dx, o.y + dy))))
}

/** 歩けるのに start から届かないマスを、壁（fill）で埋める。届いたマスの数を返す。 */
export function fillUnreachable(grid: Grid, start: Point, fill: string, blocked: ReadonlySet<string> = new Set()): number {
  const dist = walkDistances(grid, start, blocked)
  grid.forEach((row, y) =>
    row.forEach((_, x) => {
      if (walkableCell(grid, x, y) && !dist.has(keyOf(x, y)) && !blocked.has(keyOf(x, y))) setCell(grid, x, y, fill)
    }),
  )
  return dist.size
}
