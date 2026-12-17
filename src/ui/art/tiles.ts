import type { Area } from '../../data/schema'
import { noise, shade, type Painter } from './paint'
import type { GroundTheme } from './themes'

/** 地上の1マスのドット数 */
export const TILE = 12

interface TileAt {
  readonly p: Painter
  readonly area: Area
  readonly x: number
  readonly y: number
  readonly ox: number
  readonly oy: number
  readonly t: GroundTheme
  readonly frame: number
}

const charAt = (area: Area, x: number, y: number): string => area.rows[y]?.[x] ?? '#'

function ground(c: TileAt, base = c.t.ground): void {
  c.p.rect(c.ox, c.oy, TILE, TILE, base)
  for (let i = 0; i < 4; i++) {
    if (noise(c.x, c.y, i) < 0.55) {
      const sx = Math.floor(noise(c.x, c.y, i + 10) * TILE)
      const sy = Math.floor(noise(c.x, c.y, i + 20) * TILE)
      c.p.put(c.ox + sx, c.oy + sy, c.t.speck)
    }
  }
}

function deco(c: TileAt): void {
  ground(c)
  const { p, ox, oy, t } = c
  const kind = noise(c.x, c.y, 31)
  if (kind < 0.5) {
    // 岩
    p.rect(ox + 3, oy + 6, 6, 3, shade(t.deco, 0.7))
    p.rect(ox + 4, oy + 5, 4, 1, t.deco)
    p.rect(ox + 4, oy + 6, 2, 1, shade(t.deco, 1.25))
  } else {
    // 結晶・草
    ;[3, 6, 8].forEach((sx, i) => p.rect(ox + sx, oy + 4 + i, 1, 6 - i, i === 1 ? shade(t.deco, 1.3) : t.deco))
  }
}

function hazard(c: TileAt): void {
  ground(c, shade(c.t.ground, 0.8))
  const { p, ox, oy, t } = c
  for (let i = 0; i < 6; i++) {
    const sx = 1 + Math.floor(noise(c.x, c.y, i + 40) * 9)
    const sy = 1 + Math.floor(noise(c.x, c.y, i + 50) * 9)
    const lit = (i + c.frame) % 3 === 0
    p.rect(ox + sx, oy + sy, 2, 2, lit ? shade(t.hazard, 1.25) : shade(t.hazard, 0.75))
  }
}

function sea(c: TileAt): void {
  const { p, ox, oy, t } = c
  p.rect(ox, oy, TILE, TILE, t.sea)
  for (let row = 2; row < TILE; row += 4) {
    const shift = (row + c.frame * 2 + c.x * 3) % 6
    p.rect(ox + shift, oy + row, 3, 1, shade(t.sea, 1.6))
  }
}

function bridge(c: TileAt): void {
  sea(c)
  const { p, ox, oy } = c
  const wood = '#b07a45'
  p.rect(ox, oy + 2, TILE, 8, wood)
  for (let sx = 0; sx < TILE; sx += 3) p.rect(ox + sx, oy + 2, 1, 8, shade(wood, 0.6))
  p.rect(ox, oy + 1, TILE, 1, shade(wood, 0.5))
  p.rect(ox, oy + 10, TILE, 1, shade(wood, 0.5))
}

function floor(c: TileAt): void {
  const { p, ox, oy, t } = c
  p.rect(ox, oy, TILE, TILE, t.floor)
  p.rect(ox, oy + TILE - 1, TILE, 1, shade(t.floor, 0.7))
  p.rect(ox + TILE - 1, oy, 1, TILE, shade(t.floor, 0.7))
  p.rect(ox, oy, TILE - 1, 1, shade(t.floor, 1.25))
  if (t.metal) {
    p.put(ox + 2, oy + 2, shade(t.floor, 1.5))
    p.put(ox + 9, oy + 9, shade(t.floor, 1.5))
  }
}

function door(c: TileAt): void {
  floor(c)
  const { p, ox, oy, t } = c
  p.rect(ox + 1, oy + 1, 10, 10, shade(t.door, 0.45))
  p.rect(ox + 2, oy + 2, 8, 8, shade(t.door, 0.8))
  for (let sy = 3; sy < 10; sy += 3) p.rect(ox + 2, oy + sy, 8, 1, t.door)
  p.rect(ox + 5, oy + 2, 2, 8, shade(t.door, 0.35))
}

function mountain(c: TileAt): void {
  ground(c)
  const { p, ox, oy, t } = c
  for (let row = 0; row < 10; row++) {
    const half = Math.floor(row * 0.6)
    const left = 6 - half - 1
    const width = half * 2 + 2
    p.rect(ox + left, oy + 1 + row, Math.ceil(width / 2), 1, shade(t.mountain, 1.1))
    p.rect(ox + left + Math.ceil(width / 2), oy + 1 + row, Math.floor(width / 2), 1, shade(t.mountain, 0.7))
  }
  p.rect(ox + 5, oy + 1, 2, 2, shade(t.mountain, 1.5))
}

function wall(c: TileAt): void {
  const { p, area, x, y, ox, oy, t } = c
  const body = shade(t.wall, 0.5)
  p.rect(ox, oy, TILE, TILE, body)
  const openAbove = charAt(area, x, y - 1) !== '#'
  const openBelow = charAt(area, x, y + 1) !== '#'
  if (t.metal) {
    p.rect(ox + (x % 2 === 0 ? 5 : 11), oy, 1, TILE, shade(t.wall, 0.35))
    p.put(ox + 2, oy + 3, shade(t.wall, 0.9))
    p.put(ox + 8, oy + 8, shade(t.wall, 0.9))
  } else {
    for (let i = 0; i < 5; i++) {
      p.put(ox + Math.floor(noise(x, y, i + 60) * TILE), oy + Math.floor(noise(x, y, i + 70) * TILE), shade(t.wall, 0.75))
    }
  }
  if (openAbove) {
    p.rect(ox, oy, TILE, 3, t.wall)
    p.rect(ox, oy, TILE, 1, shade(t.wall, 1.3))
  }
  if (openBelow) p.rect(ox, oy + TILE - 2, TILE, 2, shade(t.wall, 0.3))
}

const DRAW: Readonly<Record<string, (c: TileAt) => void>> = {
  '.': (c) => ground(c),
  '*': deco,
  '%': hazard,
  b: bridge,
  '=': floor,
  '+': door,
  '^': mountain,
  '~': sea,
  '#': wall,
}

/** 1マスの地形を描く */
export function drawTile(p: Painter, area: Area, x: number, y: number, t: GroundTheme, frame: number): void {
  const draw = DRAW[charAt(area, x, y)] ?? wall
  draw({ p, area, x, y, ox: x * TILE, oy: y * TILE, t, frame })
}
