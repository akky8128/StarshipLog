import type { PlacedObject } from '../../engine/map'
import { shade, stamp, type Painter } from './paint'
import { drawFigure } from './people'
import { TILE } from './tiles'

const SHIP = [
  '............',
  '.....ww.....',
  '....wccw....',
  '....wccw....',
  '...wwwwww...',
  '..wwgwwgww..',
  '.wwwwwwwwww.',
  '.gwwwwwwwwg.',
  '.g.wwwwww.g.',
  '...g.oo.g...',
  '.....oo.....',
  '............',
]

const SHOP = [
  '.rrrrrrrrrr.',
  'rwrwrwrwrwrw',
  'rwrwrwrwrwrw',
  '.d........d.',
  '.d..yy....d.',
  '.d.yyyy...d.',
  '.dmmmmmmmmd.',
  '.mllllllllm.',
  '.mmmmmmmmmm.',
  '.m........m.',
  '.m........m.',
  '............',
]

type Draw = (p: Painter, x: number, y: number, frame: number) => void

const crate: Draw = (p, x, y) => {
  const wood = '#a8743e'
  p.rect(x + 2, y + 3, 8, 8, wood)
  p.rect(x + 2, y + 3, 8, 1, shade(wood, 1.3))
  p.rect(x + 2, y + 10, 8, 1, shade(wood, 0.5))
  for (let i = 0; i < 8; i++) p.put(x + 2 + i, y + 3 + i, shade(wood, 0.6))
}

const locker: Draw = (p, x, y) => {
  p.rect(x + 3, y + 1, 6, 10, '#6f7d92')
  p.rect(x + 3, y + 1, 6, 1, '#b8c4d6')
  ;[3, 5, 7].forEach((sy) => p.rect(x + 4, y + sy, 4, 1, '#3a4252'))
  p.put(x + 7, y + 9, '#ffd84a')
}

const board: Draw = (p, x, y) => {
  p.rect(x + 2, y + 8, 1, 4, '#5a3a28')
  p.rect(x + 9, y + 8, 1, 4, '#5a3a28')
  p.rect(x + 1, y + 2, 10, 7, '#8a5a3a')
  p.rect(x + 2, y + 3, 3, 3, '#f4f1e8')
  p.rect(x + 6, y + 3, 4, 2, '#ffe070')
  p.rect(x + 6, y + 6, 3, 2, '#f4f1e8')
}

const terminal =
  (antenna: boolean): Draw =>
  (p, x, y, frame) => {
    p.rect(x + 2, y + 4, 8, 7, '#3a4252')
    p.rect(x + 3, y + 5, 6, 3, frame % 2 === 0 ? '#60e0ff' : '#3aa0c0')
    p.rect(x + 3, y + 9, 1, 1, '#e0503a')
    p.rect(x + 5, y + 9, 1, 1, '#ffe070')
    if (antenna) {
      p.rect(x + 8, y, 1, 4, '#b8c4d6')
      p.put(x + 8, y, frame % 2 === 0 ? '#e0503a' : '#5a2020')
    }
  }

const windowPane: Draw = (p, x, y) => {
  p.rect(x + 1, y + 1, 10, 9, '#8fa3b3')
  p.rect(x + 2, y + 2, 8, 7, '#0a0e1a')
  p.put(x + 4, y + 4, '#ffffff')
  p.put(x + 8, y + 3, '#7080a0')
  p.put(x + 6, y + 7, '#c8d4ff')
}

const monument: Draw = (p, x, y) => {
  p.rect(x + 3, y + 1, 6, 10, '#8a8a8a')
  p.rect(x + 3, y + 1, 6, 1, '#c0c0c0')
  ;[3, 5, 7].forEach((sy) => p.rect(x + 4, y + sy, 4, 1, '#5a5a5a'))
  p.rect(x + 2, y + 10, 8, 2, '#5a5a5a')
}

const capsule: Draw = (p, x, y) => {
  p.rect(x + 2, y + 1, 8, 10, '#b8c4d6')
  p.rect(x + 3, y + 2, 6, 7, '#9ee8ff')
  p.rect(x + 4, y + 3, 1, 4, '#ffffff')
  p.rect(x + 2, y + 10, 8, 1, '#6f7d92')
}

const OBJECT_ART: Readonly<Record<string, Draw>> = {
  缶: locker,
  掲: board,
  機: terminal(false),
  通: terminal(true),
  窓: windowPane,
  碑: monument,
  棺: capsule,
}

/** 物語の場所の目印：光る枠と、場所の1文字 */
function drawSite(p: Painter, obj: PlacedObject, x: number, y: number, frame: number): void {
  const glow = frame % 2 === 0 ? '#ff7af0' : '#a64dff'
  p.rect(x, y, TILE, TILE, shade(glow, 0.3))
  p.rect(x, y, TILE, 1, glow)
  p.rect(x, y + TILE - 1, TILE, 1, glow)
  p.rect(x, y, 1, TILE, glow)
  p.rect(x + TILE - 1, y, 1, TILE, glow)
  const ctx = p.ctx
  if (!ctx) return
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${Math.round(TILE * p.px * 0.78)}px "DotGothic16", "Hiragino Kaku Gothic ProN", sans-serif`
  ctx.fillText(obj.glyph, (x + TILE / 2) * p.px, (y + TILE / 2 + 0.5) * p.px)
}

/** 地図の上の物を1つ描く */
export function drawObject(p: Painter, obj: PlacedObject, frame: number): void {
  const x = obj.x * TILE
  const y = obj.y * TILE
  if (obj.kind === 'site') return drawSite(p, obj, x, y, frame)
  if (obj.kind === 'ship') return stamp(p, x, y, SHIP, { w: '#e8ecf4', c: '#60e0ff', g: '#6f7d92', o: frame % 2 === 0 ? '#f0a030' : '#e0503a' })
  if (obj.kind === 'shop') return stamp(p, x, y, SHOP, { r: '#e0503a', w: '#f4f1e8', d: '#5a3a28', y: '#ffe070', m: '#8a5a3a', l: '#c89a5a' })
  const art = OBJECT_ART[obj.glyph]
  if (art) return art(p, x, y, frame)
  if (obj.kind === 'npc') return drawFigure(p, x, y, obj.id, obj.glyph === '影' ? 'alien' : 'human', obj.glyph === '影' ? '#2a2a34' : null)
  return crate(p, x, y, frame)
}
