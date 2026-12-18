import type { PlaceInfo } from '../data/gameData'
import type { Point } from '../data/schema'
import { cellAt, fillUnreachable, keyOf, makeGrid, setCell, type Grid } from './mapgenKit'
import type { MapLayout } from './mapgen'
import type { Rng } from './rng'

// 屋外の地図：岩や湖の広がる地表と、着陸場のまわりの小さな基地（中には空気がある）

export const OUTDOOR_W = 24
export const OUTDOOR_H = 14
const BASE_W = 7
const BASE_H = 5
/** 地図のうち、歩いて行ける所がこれより狭ければ作り直す */
const MIN_OPEN = 0.38
/** 水場の種をまく割合（高いほど湖が大きくなり、歩ける所が減る） */
const WATER_RATE = 0.42

function rocks(rng: Rng, seedRate: number): Grid {
  let grid = makeGrid(OUTDOOR_W, OUTDOOR_H, '.')
  const edge = (x: number, y: number) => x === 0 || y === 0 || x === OUTDOOR_W - 1 || y === OUTDOOR_H - 1
  grid.forEach((row, y) => row.forEach((_, x) => setCell(grid, x, y, edge(x, y) || rng.next() < seedRate ? '^' : '.')))
  for (let i = 0; i < 4; i++) {
    const prev = grid
    grid = prev.map((row, y) =>
      row.map((_, x) => {
        if (edge(x, y)) return '^'
        let n = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((cellAt(prev, x + dx, y + dy) ?? '^') === '^') n++
        return n >= 5 ? '^' : '.'
      }),
    )
  }
  return grid
}

interface Base {
  readonly x: number
  readonly y: number
  readonly door: Point
  readonly ship: Point
  readonly start: Point
  readonly shop: Point
  readonly outward: number
}

function placeBase(rng: Rng): Base {
  const left = rng.next() < 0.5
  const x = left ? 1 : OUTDOOR_W - 1 - BASE_W
  const y = rng.int(1, OUTDOOR_H - 1 - BASE_H)
  const mid = y + 2
  return left
    ? { x, y, door: { x: x + BASE_W - 1, y: mid }, ship: { x: x + 1, y: mid }, start: { x: x + 2, y: mid }, shop: { x: x + 4, y: y + 1 }, outward: 1 }
    : { x, y, door: { x, y: mid }, ship: { x: x + BASE_W - 2, y: mid }, start: { x: x + BASE_W - 3, y: mid }, shop: { x: x + 2, y: y + 1 }, outward: -1 }
}

function carveBase(grid: Grid, base: Base): void {
  for (let dy = 0; dy < BASE_H; dy++) {
    for (let dx = 0; dx < BASE_W; dx++) {
      const wall = dx === 0 || dy === 0 || dx === BASE_W - 1 || dy === BASE_H - 1
      setCell(grid, base.x + dx, base.y + dy, wall ? '#' : '=')
    }
  }
  setCell(grid, base.door.x, base.door.y, '+')
  // 扉の外は少し開けておく
  for (let i = 1; i <= 3; i++) {
    for (let dy = -1; dy <= 1; dy++) setCell(grid, base.door.x + base.outward * i, base.door.y + dy, '.')
  }
}

const inBase = (base: Base, x: number, y: number) => x >= base.x && x < base.x + BASE_W && y >= base.y && y < base.y + BASE_H

/** 屋外の地面だけに、条件に合うマスを ch に変える */
function scatter(grid: Grid, base: Base, pick: (x: number, y: number) => boolean, ch: string): void {
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c === '.' && !inBase(base, x, y) && Math.abs(x - base.door.x) + Math.abs(y - base.door.y) > 3 && pick(x, y)) setCell(grid, x, y, ch)
    }),
  )
}

function addWater(rng: Rng, grid: Grid, base: Base): void {
  const pool = rocks(rng, WATER_RATE)
  scatter(grid, base, (x, y) => cellAt(pool, x, y) === '^' && Math.abs(x - base.door.x) > 5, '~')
}

function addHazards(rng: Rng, grid: Grid, base: Base): void {
  const blobs = rng.int(4, 7)
  for (let i = 0; i < blobs; i++) {
    let x = rng.int(1, OUTDOOR_W - 2)
    let y = rng.int(1, OUTDOOR_H - 2)
    const size = rng.int(2, 5)
    for (let s = 0; s < size; s++) {
      if (cellAt(grid, x, y) === '.' && !inBase(base, x, y) && Math.abs(x - base.door.x) + Math.abs(y - base.door.y) > 3) setCell(grid, x, y, '%')
      x += rng.int(-1, 1)
      y += rng.int(-1, 1)
    }
  }
}

export function buildOutdoor(rng: Rng, place: PlaceInfo): MapLayout | null {
  const grid = rocks(rng, 0.4)
  const base = placeBase(rng)
  carveBase(grid, base)
  if (place.map.water) addWater(rng, grid, base)
  if (place.map.hazard) addHazards(rng, grid, base)
  scatter(grid, base, () => rng.next() < 0.06, '*')
  const hasShop = (place.shop ?? []).length > 0
  const objects = new Set([keyOf(base.ship.x, base.ship.y), ...(hasShop ? [keyOf(base.shop.x, base.shop.y)] : [])])
  const reached = fillUnreachable(grid, base.start, '^', objects)
  if (reached < OUTDOOR_W * OUTDOOR_H * MIN_OPEN) return null
  const spots: Point[] = []
  grid.forEach((row, y) => row.forEach((c, x) => (c === '.' || c === '*') && spots.push({ x, y })))
  return { grid, start: base.start, ship: base.ship, shop: hasShop ? base.shop : null, spots }
}
