import type { LookKind } from '../../engine/recall'
import { shade, type Painter } from './paint'
import { drawFigure, drawPlayer } from './people'
import { stars } from './sky'

export const CABIN_W = 160
export const CABIN_H = 56

/** 船内に座る仲間（居なければ null） */
export interface CabinCrew {
  readonly id: string
  readonly look: LookKind
  readonly color: string | null
}

const WALL = '#1c2430'

function console_(p: Painter, frame: number): void {
  p.rect(36, 36, 88, 8, '#2c3a47')
  p.rect(36, 36, 88, 1, '#4a5c6c')
  const lights = ['#e0503a', '#ffe070', '#60e0ff', '#7ad67a']
  for (let i = 0; i < 10; i++) {
    const on = (i * 7 + frame) % 5 !== 0
    p.rect(42 + i * 8, 39, 2, 2, on ? (lights[i % lights.length] as string) : '#1a222c')
  }
  p.rect(70, 30, 20, 6, '#14202c')
  p.rect(71, 31, 18, 4, frame % 2 === 0 ? '#2a8aa8' : '#2a7a98')
}

function seat(p: Painter, x: number): void {
  p.rect(x, 38, 10, 8, '#5a4a6a')
  p.rect(x + 1, 30, 8, 9, '#6a5a7a')
  p.rect(x + 1, 30, 8, 1, '#8a7a9a')
  p.rect(x + 4, 46, 2, 2, '#3a3a44')
}

/** 船内の一枚絵。窓の外は星空、操縦席に自分、隣に仲間。 */
export function drawCabin(p: Painter, crew: CabinCrew | null, seed: number, frame: number): void {
  p.rect(0, 0, CABIN_W, CABIN_H, WALL)
  for (let x = 0; x < CABIN_W; x += 20) p.rect(x, 0, 1, 48, shade(WALL, 0.6))
  p.rect(0, 2, CABIN_W, 1, shade(WALL, 1.5))
  // 窓
  p.rect(46, 4, 68, 26, '#8fa3b3')
  stars(p, 48, 6, 64, 22, seed, frame)
  p.rect(79, 6, 2, 22, '#8fa3b3')
  // 床
  p.rect(0, 48, CABIN_W, 8, '#2a2f38')
  p.rect(0, 48, CABIN_W, 1, '#4a5260')
  for (let x = 4; x < CABIN_W; x += 12) p.rect(x, 52, 6, 1, '#ffd84a')
  console_(p, frame)
  seat(p, 22)
  seat(p, 128)
  drawPlayer(p, 21, 36)
  if (crew) drawFigure(p, 127, 36, crew.id, crew.look, crew.color)
  // 天井の明かり
  p.rect(18, 0, 14, 2, frame % 6 === 0 ? '#c8b060' : '#ffe9a0')
  p.rect(128, 0, 14, 2, '#ffe9a0')
}
