import type { PlaceInfo } from '../data/gameData'
import type { Point } from '../data/schema'
import { cellAt, fillUnreachable, keyOf, makeGrid, setCell, type Grid } from './mapgenKit'
import type { MapLayout } from './mapgen'
import { pick, type Rng } from './rng'

// 屋内の地図：部屋と通路（駅・漂流船・都市）。部屋の割り方は二分割の繰り返し。

export const INDOOR_W = 22
export const INDOOR_H = 13
const MIN_LEAF_W = 5
const MIN_LEAF_H = 4
const MAX_DEPTH = 4
/** 歩いて行けるマスがこれより少なければ作り直す */
const MIN_REACHED = 70

interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

function carveRoom(rng: Rng, grid: Grid, leaf: Rect, floor: string): Rect {
  const w = rng.int(3, Math.max(3, leaf.w - 2))
  const h = rng.int(2, Math.max(2, leaf.h - 2))
  const x = leaf.x + rng.int(1, Math.max(1, leaf.w - w - 1))
  const y = leaf.y + rng.int(1, Math.max(1, leaf.h - h - 1))
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) setCell(grid, x + dx, y + dy, floor)
  return { x, y, w, h }
}

const cellIn = (rng: Rng, r: Rect): Point => ({ x: rng.int(r.x, r.x + r.w - 1), y: rng.int(r.y, r.y + r.h - 1) })

/** 2つの部屋を、曲がり角1つの通路でつなぐ */
function connect(rng: Rng, grid: Grid, a: Rect, b: Rect, floor: string): void {
  const from = cellIn(rng, a)
  const to = cellIn(rng, b)
  const corner = rng.next() < 0.5 ? { x: to.x, y: from.y } : { x: from.x, y: to.y }
  const line = (p: Point, q: Point) => {
    const steps = Math.abs(q.x - p.x) + Math.abs(q.y - p.y)
    for (let i = 0; i <= steps; i++) {
      const x = p.x + Math.sign(q.x - p.x) * Math.min(i, Math.abs(q.x - p.x))
      const y = p.y + Math.sign(q.y - p.y) * Math.max(0, i - Math.abs(q.x - p.x))
      if (cellAt(grid, x, y) === '#') setCell(grid, x, y, floor)
    }
  }
  line(from, corner)
  line(corner, to)
}

function split(rng: Rng, grid: Grid, r: Rect, depth: number, floor: string): Rect[] {
  const canX = r.w >= MIN_LEAF_W * 2 + 1
  const canY = r.h >= MIN_LEAF_H * 2
  const stop = depth >= MAX_DEPTH || (!canX && !canY) || (depth >= 2 && rng.next() < 0.2)
  if (stop) return [carveRoom(rng, grid, r, floor)]
  const byX = canX && (!canY || r.w / r.h > 1.4 || rng.next() < 0.5)
  const [a, b]: [Rect, Rect] = byX
    ? ((cut) => [{ ...r, w: cut - r.x }, { ...r, x: cut, w: r.x + r.w - cut }])(rng.int(r.x + MIN_LEAF_W, r.x + r.w - MIN_LEAF_W))
    : ((cut) => [{ ...r, h: cut - r.y }, { ...r, y: cut, h: r.y + r.h - cut }])(rng.int(r.y + MIN_LEAF_H, r.y + r.h - MIN_LEAF_H))
  const roomsA = split(rng, grid, a, depth + 1, floor)
  const roomsB = split(rng, grid, b, depth + 1, floor)
  connect(rng, grid, pick(rng, roomsA), pick(rng, roomsB), floor)
  return [...roomsA, ...roomsB]
}

const inRoom = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h

export function buildIndoor(rng: Rng, place: PlaceInfo): MapLayout | null {
  const floor = place.map.air ? '=' : '.'
  const grid = makeGrid(INDOOR_W, INDOOR_H, '#')
  const rooms = split(rng, grid, { x: 0, y: 0, w: INDOOR_W, h: INDOOR_H }, 0, floor)
  if (rooms.length < 4) return null
  const home = pick(rng, rooms)
  const ship = { x: home.x, y: home.y }
  const start = { x: home.x + 1, y: home.y }
  const roomCells: Point[] = []
  grid.forEach((row, y) => row.forEach((c, x) => c === floor && rooms.some((r) => inRoom(r, x, y)) && roomCells.push({ x, y })))
  roomCells
    .filter((p) => !inRoom(home, p.x, p.y))
    .forEach((p) => {
      const roll = rng.next()
      if (place.map.hazard && roll < 0.07) setCell(grid, p.x, p.y, '%')
      else if (roll > 0.96) setCell(grid, p.x, p.y, '*')
    })
  const reached = fillUnreachable(grid, start, '#', new Set([keyOf(ship.x, ship.y)]))
  if (reached < MIN_REACHED) return null
  const spots = roomCells.filter((p) => {
    const c = cellAt(grid, p.x, p.y)
    return (c === floor || c === '*') && !inRoom(home, p.x, p.y)
  })
  return { grid, start, ship, shop: null, spots }
}
